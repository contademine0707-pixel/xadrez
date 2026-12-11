import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { prisma } from '../server.js';
import GameService from '../services/game.js';

// Mapa de sockets por usuário
const userSockets = new Map();
// Mapa de salas de jogo
const gameRooms = new Map();

export const setupSocketHandlers = (socket, io) => {
  let currentUserId = null;
  let currentGameId = null;

  // Autenticação via socket
  socket.on('auth', async (token) => {
    try {
      if (!token) {
        socket.emit('auth_error', { message: 'Token necessário' });
        return;
      }

      const decoded = jwt.verify(token, config.jwtSecret);
      const session = await prisma.userSession.findUnique({
        where: { token },
        include: { user: true },
      });

      if (!session || session.expiresAt < new Date()) {
        socket.emit('auth_error', { message: 'Sessão expirada' });
        return;
      }

      currentUserId = session.user.id;
      socket.userId = currentUserId;
      socket.user = session.user;

      // Registrar socket do usuário
      if (!userSockets.has(currentUserId)) {
        userSockets.set(currentUserId, new Set());
      }
      userSockets.get(currentUserId).add(socket.id);

      // Marcar usuário como online
      await prisma.user.update({
        where: { id: currentUserId },
        data: { isOnline: true },
      });

      // Notificar outros que usuário ficou online
      socket.broadcast.emit('user_online', { userId: currentUserId, username: session.user.username });

      // Enviar desafios pendentes
      const challenges = await prisma.challenge.findMany({
        where: { challengedId: currentUserId, status: 'PENDING' },
        include: { challenger: { select: { id: true, username: true, avatar: true, ratings: true } } },
      });

      socket.emit('auth_success', {
        user: session.user,
        challenges,
      });

      console.log(`Usuário autenticado via socket: ${session.user.username} (${socket.id})`);
    } catch (error) {
      socket.emit('auth_error', { message: 'Token inválido' });
    }
  });

  // Entrar na sala de uma partida
  socket.on('join_game', async (gameId) => {
    if (!currentUserId) {
      socket.emit('error', { message: 'Não autenticado' });
      return;
    }

    const gameState = await GameService.getGameState(gameId, currentUserId);
    if (!gameState) {
      socket.emit('error', { message: 'Partida não encontrada' });
      return;
    }

    if (!gameState.isPlayer) {
      socket.emit('error', { message: 'Você não é jogador desta partida' });
      return;
    }

    currentGameId = gameId;
    socket.join(`game:${gameId}`);

    // Registrar na sala
    if (!gameRooms.has(gameId)) {
      gameRooms.set(gameId, new Map());
    }
    gameRooms.get(gameId).set(currentUserId, socket.id);

    // Notificar oponente que conectou
    socket.to(`game:${gameId}`).emit('opponent_connected', { userId: currentUserId });

    // Enviar estado atual
    socket.emit('game_state', gameState);
  });

  // Sair da sala
  socket.on('leave_game', () => {
    if (currentGameId) {
      socket.leave(`game:${currentGameId}`);
      if (gameRooms.has(currentGameId)) {
        gameRooms.get(currentGameId).delete(currentUserId);
        if (gameRooms.get(currentGameId).size === 0) {
          gameRooms.delete(currentGameId);
        }
      }
      socket.to(`game:${currentGameId}`).emit('opponent_disconnected', { userId: currentUserId });
      currentGameId = null;
    }
  });

  // Fazer movimento
  socket.on('make_move', async (data) => {
    if (!currentUserId || !currentGameId) {
      socket.emit('error', { message: 'Não está em uma partida' });
      return;
    }

    try {
      const result = await GameService.makeMove(currentGameId, currentUserId, data.move);

      // Enviar para ambos os jogadores
      io.to(`game:${currentGameId}`).emit('move_made', {
        move: data.move,
        san: result.move.san,
        fen: result.fen,
        turn: result.move.color === 'w' ? 'b' : 'w',
        whiteTimeLeft: result.game.whiteTimeLeft,
        blackTimeLeft: result.game.blackTimeLeft,
        status: result.status,
        result: result.result,
        winnerId: result.winnerId,
      });

      // Se acabou, enviar estado final
      if (result.status === 'FINISHED') {
        const finalState = await GameService.getGameState(currentGameId, currentUserId);
        io.to(`game:${currentGameId}`).emit('game_over', finalState);
      }
    } catch (error) {
      socket.emit('move_error', { message: error.message });
    }
  });

  // Oferecer empate
  socket.on('offer_draw', async () => {
    if (!currentUserId || !currentGameId) return;

    socket.to(`game:${currentGameId}`).emit('draw_offered', { from: currentUserId });
  });

  // Aceitar empate
  socket.on('accept_draw', async () => {
    if (!currentUserId || !currentGameId) return;

    try {
      const result = await GameService.acceptDraw(currentGameId, currentUserId);
      const finalState = await GameService.getGameState(currentGameId, currentUserId);
      io.to(`game:${currentGameId}`).emit('game_over', finalState);
    } catch (error) {
      socket.emit('error', { message: error.message });
    }
  });

  // Desistir
  socket.on('resign', async () => {
    if (!currentUserId || !currentGameId) return;

    try {
      const result = await GameService.resign(currentGameId, currentUserId);
      const finalState = await GameService.getGameState(currentGameId, currentUserId);
      io.to(`game:${currentGameId}`).emit('game_over', finalState);
    } catch (error) {
      socket.emit('error', { message: error.message });
    }
  });

  // Chat da partida
  socket.on('chat_message', (message) => {
    if (!currentUserId || !currentGameId) return;

    socket.to(`game:${currentGameId}`).emit('chat_message', {
      from: currentUserId,
      username: socket.user?.username,
      message,
      timestamp: new Date().toISOString(),
    });
  });

  // Desafiar jogador
  socket.on('challenge', async (data) => {
    if (!currentUserId) return;

    const { challengedId, timeControl, initialTime, increment, rated } = data;

    // Verificar se o desafiado está online
    const challengedSockets = userSockets.get(challengedId);
    if (!challengedSockets || challengedSockets.size === 0) {
      socket.emit('challenge_error', { message: 'Jogador offline' });
      return;
    }

    // Criar desafio no banco
    const expiresAt = new Date(Date.now() + 2 * 60 * 1000);
    const challenge = await prisma.challenge.create({
      data: {
        challengerId: currentUserId,
        challengedId,
        timeControl,
        initialTime: parseInt(initialTime),
        increment: parseInt(increment) || 0,
        rated: rated !== false,
        expiresAt,
      },
      include: {
        challenger: { select: { id: true, username: true, avatar: true, ratings: true } },
      },
    });

    // Enviar para o desafiado
    for (const sockId of challengedSockets) {
      io.to(sockId).emit('challenge_received', challenge);
    }

    socket.emit('challenge_sent', challenge);
  });

  // Aceitar desafio via socket
  socket.on('accept_challenge', async (challengeId) => {
    if (!currentUserId) return;

    const challenge = await prisma.challenge.findUnique({
      where: { id: challengeId },
      include: { challenger: true, challenged: true },
    });

    if (!challenge || challenge.challengedId !== currentUserId || challenge.status !== 'PENDING') {
      socket.emit('error', { message: 'Desafio inválido' });
      return;
    }

    // Criar partida
    const game = await GameService.createGame(
      challenge.challengerId,
      challenge.challengedId,
      challenge.timeControl,
      challenge.initialTime,
      challenge.increment,
      challenge.rated
    );

    await prisma.challenge.update({
      where: { id: challengeId },
      data: { status: 'ACCEPTED', respondedAt: new Date(), gameId: game.id },
    });

    // Notificar ambos
    const challengerSockets = userSockets.get(challenge.challengerId) || new Set();
    const challengedSockets = userSockets.get(challenge.challengedId) || new Set();

    for (const sockId of [...challengerSockets, ...challengedSockets]) {
      io.to(sockId).emit('challenge_accepted', { game });
    }
  });

  // Recusar desafio
  socket.on('decline_challenge', async (challengeId) => {
    if (!currentUserId) return;

    const challenge = await prisma.challenge.findUnique({ where: { id: challengeId } });
    if (!challenge || challenge.challengedId !== currentUserId || challenge.status !== 'PENDING') {
      return;
    }

    await prisma.challenge.update({
      where: { id: challengeId },
      data: { status: 'DECLINED', respondedAt: new Date() },
    });

    const challengerSockets = userSockets.get(challenge.challengerId) || new Set();
    for (const sockId of challengerSockets) {
      io.to(sockId).emit('challenge_declined', { challengeId });
    }
  });

  // Sincronização de tempo (ping/pong para latência)
  socket.on('time_sync', (clientTime) => {
    socket.emit('time_sync', { clientTime, serverTime: Date.now() });
  });

  // Heartbeat
  socket.on('ping', () => {
    socket.emit('pong', { timestamp: Date.now() });
  });

  // Desconexão
  socket.on('disconnect', async () => {
    console.log(`Socket desconectado: ${socket.id} (user: ${currentUserId})`);

    // Remover socket do mapa
    if (currentUserId && userSockets.has(currentUserId)) {
      userSockets.get(currentUserId).delete(socket.id);
      if (userSockets.get(currentUserId).size === 0) {
        userSockets.delete(currentUserId);

        // Marcar offline após um delay (para evitar flicker em reconexão rápida)
        setTimeout(async () => {
          if (!userSockets.has(currentUserId)) {
            await prisma.user.update({
              where: { id: currentUserId },
              data: { isOnline: false },
            }).catch(() => {});
            io.emit('user_offline', { userId: currentUserId });
          }
        }, 5000);
      }
    }

    // Sair da sala do jogo
    if (currentGameId) {
      socket.leave(`game:${currentGameId}`);
      if (gameRooms.has(currentGameId)) {
        gameRooms.get(currentGameId).delete(currentUserId);
        socket.to(`game:${currentGameId}`).emit('opponent_disconnected', { userId: currentUserId });
        if (gameRooms.get(currentGameId).size === 0) {
          gameRooms.delete(currentGameId);
        }
      }
    }
  });
};

// Funções auxiliares para enviar notificações
export const notifyUser = (io, userId, event, data) => {
  const sockets = userSockets.get(userId);
  if (sockets) {
    for (const sockId of sockets) {
      io.to(sockId).emit(event, data);
    }
  }
};

export const broadcastToGame = (io, gameId, event, data, excludeUserId = null) => {
  const room = gameRooms.get(gameId);
  if (room) {
    for (const [uid, sockId] of room) {
      if (uid !== excludeUserId) {
        io.to(sockId).emit(event, data);
      }
    }
  }
};

export { userSockets, gameRooms };