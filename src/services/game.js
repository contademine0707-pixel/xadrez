import { Chess } from 'chess.js';
import { RatingSystem } from './rating.js';
import { prisma } from '../server.js';

export class GameService {
  // Criar nova partida
  static async createGame(whiteId, blackId, timeControl, initialTime, increment, rated = true) {
    const game = await prisma.game.create({
      data: {
        whiteId,
        blackId,
        timeControl,
        initialTime,
        increment,
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        pgn: '',
        moves: '',
        status: 'ACTIVE',
        startedAt: new Date(),
        whiteTimeLeft: initialTime,
        blackTimeLeft: initialTime,
        lastMoveAt: new Date(),
      },
      include: {
        white: { select: { id: true, username: true, boardTheme: true, pieceTheme: true } },
        black: { select: { id: true, username: true, boardTheme: true, pieceTheme: true } },
      },
    });

    return game;
  }

  // Obter estado do jogo para um jogador
  static async getGameState(gameId, userId) {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        white: { select: { id: true, username: true, boardTheme: true, pieceTheme: true, avatar: true } },
        black: { select: { id: true, username: true, boardTheme: true, pieceTheme: true, avatar: true } },
      },
    });

    if (!game) return null;

    const chess = new Chess(game.fen);
    const isWhite = game.whiteId === userId;
    const isBlack = game.blackId === userId;
    const isPlayer = isWhite || isBlack;

    // Calcular tempo restante
    let whiteTimeLeft = game.whiteTimeLeft;
    let blackTimeLeft = game.blackTimeLeft;

    if (game.status === 'ACTIVE' && game.lastMoveAt) {
      const elapsed = (Date.now() - new Date(game.lastMoveAt).getTime()) / 1000;
      if (chess.turn() === 'w') {
        whiteTimeLeft = Math.max(0, (game.whiteTimeLeft || game.initialTime) - elapsed);
      } else {
        blackTimeLeft = Math.max(0, (game.blackTimeLeft || game.initialTime) - elapsed);
      }
    }

    // Verificar timeout
    if (game.status === 'ACTIVE' && (whiteTimeLeft <= 0 || blackTimeLeft <= 0)) {
      await this.handleTimeout(game.id);
      return this.getGameState(gameId, userId);
    }

    return {
      id: game.id,
      fen: game.fen,
      pgn: game.pgn,
      moves: game.moves,
      status: game.status,
      turn: chess.turn(),
      isCheck: chess.isCheck(),
      isCheckmate: chess.isCheckmate(),
      isStalemate: chess.isStalemate(),
      isDraw: chess.isDraw(),
      isGameOver: chess.isGameOver(),
      white: game.white,
      black: game.black,
      whiteTimeLeft: Math.round(whiteTimeLeft),
      blackTimeLeft: Math.round(blackTimeLeft),
      initialTime: game.initialTime,
      increment: game.increment,
      timeControl: game.timeControl,
      rated: game.rated !== false,
      isWhite,
      isBlack,
      isPlayer,
      result: game.result,
      winnerId: game.winnerId,
      startedAt: game.startedAt,
      endedAt: game.endedAt,
      legalMoves: isPlayer ? chess.moves({ verbose: true }) : [],
    };
  }

  // Fazer movimento
  static async makeMove(gameId, userId, move) {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      include: {
        white: { select: { id: true, ratings: true } },
        black: { select: { id: true, ratings: true } },
      },
    });

    if (!game) throw new Error('Partida não encontrada');
    if (game.status !== 'ACTIVE') throw new Error('Partida não está ativa');

    const isWhite = game.whiteId === userId;
    const isBlack = game.blackId === userId;
    if (!isWhite && !isBlack) throw new Error('Você não é jogador desta partida');

    const chess = new Chess(game.fen);
    const turn = chess.turn();

    // Verificar se é a vez do jogador
    if ((turn === 'w' && !isWhite) || (turn === 'b' && !isBlack)) {
      throw new Error('Não é sua vez');
    }

    // Tentar fazer o movimento
    let moveResult;
    try {
      moveResult = chess.move(move, { sloppy: true });
    } catch (e) {
      throw new Error('Movimento inválido');
    }

    if (!moveResult) throw new Error('Movimento inválido');

    // Calcular tempo
    const now = new Date();
    const lastMoveAt = game.lastMoveAt ? new Date(game.lastMoveAt) : now;
    const elapsed = (now - lastMoveAt) / 1000;

    let whiteTimeLeft = game.whiteTimeLeft || game.initialTime;
    let blackTimeLeft = game.blackTimeLeft || game.initialTime;

    if (turn === 'w') {
      whiteTimeLeft = Math.max(0, whiteTimeLeft - elapsed) + game.increment;
    } else {
      blackTimeLeft = Math.max(0, blackTimeLeft - elapsed) + game.increment;
    }

    // Verificar fim de jogo
    let status = 'ACTIVE';
    let result = null;
    let winnerId = null;

    if (chess.isCheckmate()) {
      status = 'FINISHED';
      result = turn === 'w' ? 'BLACK_WINS' : 'WHITE_WINS';
      winnerId = turn === 'w' ? game.blackId : game.whiteId;
    } else if (chess.isStalemate()) {
      status = 'FINISHED';
      result = 'STALEMATE';
    } else if (chess.isThreefoldRepetition()) {
      status = 'FINISHED';
      result = 'THREEFOLD_REPETITION';
    } else if (chess.isInsufficientMaterial()) {
      status = 'FINISHED';
      result = 'INSUFFICIENT_MATERIAL';
    } else if (chess.isDraw()) {
      status = 'FINISHED';
      result = 'DRAW';
    }

    // Atualizar partida
    const updatedGame = await prisma.game.update({
      where: { id: gameId },
      data: {
        fen: chess.fen(),
        pgn: chess.pgn(),
        moves: game.moves + (game.moves ? ' ' : '') + moveResult.san,
        status,
        result,
        winnerId,
        whiteTimeLeft: Math.round(whiteTimeLeft),
        blackTimeLeft: Math.round(blackTimeLeft),
        lastMoveAt: now,
        endedAt: status === 'FINISHED' ? now : null,
      },
    });

    // Se acabou, atualizar ratings
    if (status === 'FINISHED' && game.rated !== false) {
      await this.updateRatings(game, result);
    }

    return {
      game: updatedGame,
      move: moveResult,
      fen: chess.fen(),
      status,
      result,
      winnerId,
    };
  }

  // Atualizar ratings após fim de jogo
  static async updateRatings(game, result) {
    const whiteRating = game.white.ratings.find(r => r.type === game.timeControl);
    const blackRating = game.black.ratings.find(r => r.type === game.timeControl);

    if (!whiteRating || !blackRating) return;

    const { white, black } = RatingSystem.applyResult(
      whiteRating.rating,
      blackRating.rating,
      result,
      game.timeControl,
      whiteRating.gamesPlayed,
      blackRating.gamesPlayed
    );

    // Atualizar ratings
    await prisma.rating.update({
      where: { id: whiteRating.id },
      data: {
        rating: white.newRating,
        gamesPlayed: whiteRating.gamesPlayed + 1,
      },
    });

    await prisma.rating.update({
      where: { id: blackRating.id },
      data: {
        rating: black.newRating,
        gamesPlayed: blackRating.gamesPlayed + 1,
      },
    });

    // Criar histórico de rating (opcional - pode adicionar modelo RatingHistory)
    console.log(`Rating update: White ${whiteRating.rating} -> ${white.newRating} (${white.change > 0 ? '+' : ''}${white.change}), Black ${blackRating.rating} -> ${black.newRating} (${black.change > 0 ? '+' : ''}${black.change})`);
  }

  // Oferecer empate
  static async offerDraw(gameId, userId) {
    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (!game || game.status !== 'ACTIVE') throw new Error('Partida não ativa');

    // Implementar lógica de oferta de empate (cooldown, etc.)
    // Por enquanto, apenas notificar o oponente via socket
    return { success: true };
  }

  // Aceitar empate
  static async acceptDraw(gameId, userId) {
    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (!game || game.status !== 'ACTIVE') throw new Error('Partida não ativa');

    const updated = await prisma.game.update({
      where: { id: gameId },
      data: {
        status: 'FINISHED',
        result: 'DRAW',
        endedAt: new Date(),
      },
    });

    if (game.rated !== false) {
      await this.updateRatings(game, 'DRAW');
    }

    return updated;
  }

  // Desistir
  static async resign(gameId, userId) {
    const game = await prisma.game.findUnique({
      where: { id: gameId },
      include: { white: true, black: true },
    });
    if (!game || game.status !== 'ACTIVE') throw new Error('Partida não ativa');

    const isWhite = game.whiteId === userId;
    const result = isWhite ? 'BLACK_WINS' : 'WHITE_WINS';
    const winnerId = isWhite ? game.blackId : game.whiteId;

    const updated = await prisma.game.update({
      where: { id: gameId },
      data: {
        status: 'FINISHED',
        result: 'RESIGNED',
        winnerId,
        endedAt: new Date(),
      },
    });

    if (game.rated !== false) {
      await this.updateRatings(game, result);
    }

    return updated;
  }

  // Timeout
  static async handleTimeout(gameId) {
    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (!game || game.status !== 'ACTIVE') return;

    const chess = new Chess(game.fen);
    const turn = chess.turn();

    // Quem está sem tempo perde
    const result = turn === 'w' ? 'BLACK_WINS' : 'WHITE_WINS';
    const winnerId = turn === 'w' ? game.blackId : game.whiteId;

    await prisma.game.update({
      where: { id: gameId },
      data: {
        status: 'FINISHED',
        result: 'TIMEOUT',
        winnerId,
        endedAt: new Date(),
      },
    });

    if (game.rated !== false) {
      await this.updateRatings(game, result);
    }
  }

  // Abortar partida (sem movimentos ou acordado)
  static async abort(gameId, userId) {
    const game = await prisma.game.findUnique({ where: { id: gameId } });
    if (!game) throw new Error('Partida não encontrada');

    const isPlayer = game.whiteId === userId || game.blackId === userId;
    if (!isPlayer) throw new Error('Não é jogador desta partida');

    // Só pode abortar se não houver movimentos ou ambos concordarem
    if (game.moves && game.moves.trim().length > 0) {
      throw new Error('Não pode abortar partida com movimentos');
    }

    await prisma.game.update({
      where: { id: gameId },
      data: { status: 'ABORTED', endedAt: new Date() },
    });

    return { success: true };
  }

  // Listar jogos do usuário
  static async getUserGames(userId, options = {}) {
    const { status, limit = 20, offset = 0 } = options;

    const where = {
      OR: [{ whiteId: userId }, { blackId: userId }],
      ...(status && { status }),
    };

    const [games, total] = await Promise.all([
      prisma.game.findMany({
        where,
        include: {
          white: { select: { id: true, username: true, avatar: true } },
          black: { select: { id: true, username: true, avatar: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.game.count({ where }),
    ]);

    return { games, total };
  }

  // Obter jogos ativos do usuário
  static async getActiveGames(userId) {
    return prisma.game.findMany({
      where: {
        OR: [{ whiteId: userId }, { blackId: userId }],
        status: { in: ['WAITING', 'ACTIVE'] },
      },
      include: {
        white: { select: { id: true, username: true } },
        black: { select: { id: true, username: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export default GameService;