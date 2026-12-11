import express from 'express';

import { prisma } from '../server.js';
import { asyncHandler, NotFoundError, ValidationError } from '../middleware/errorHandler.js';

const router = express.Router();

// Buscar usuário por username ou ID
router.get('/:identifier', asyncHandler(async (req, res) => {
  const { identifier } = req.params;

  const user = await prisma.user.findFirst({
    where: {
      OR: [
        { id: identifier },
        { username: identifier },
      ],
    },
    select: {
      id: true,
      username: true,
      avatar: true,
      createdAt: true,
      boardTheme: true,
      pieceTheme: true,
      boardSize: true,
      ratings: true,
      _count: {
        select: {
          gamesAsWhite: { where: { status: 'FINISHED' } },
          gamesAsBlack: { where: { status: 'FINISHED' } },
        },
      },
    },
  });

  if (!user) throw new NotFoundError('Usuário');

  // Calcular estatísticas
  const totalGames = user._count.gamesAsWhite + user._count.gamesAsBlack;

  // Buscar histórico recente
  const recentGames = await prisma.game.findMany({
    where: {
      OR: [{ whiteId: user.id }, { blackId: user.id }],
      status: 'FINISHED',
    },
    include: {
      white: { select: { id: true, username: true } },
      black: { select: { id: true, username: true } },
    },
    orderBy: { endedAt: 'desc' },
    take: 10,
  });

  res.json({ user: { ...user, totalGames, recentGames } });
}));

// Buscar estatísticas detalhadas do usuário logado
router.get('/me/stats', asyncHandler(async (req, res) => {
  const userId = req.user.id;

  // Ratings atuais
  const ratings = await prisma.rating.findMany({ where: { userId } });

  // Contar vitórias/derrotas/empates por controle de tempo
  const stats = await Promise.all(
    ['CLASSICAL', 'RAPID', 'BLITZ', 'BULLET'].map(async (tc) => {
      const games = await prisma.game.findMany({
        where: {
          OR: [{ whiteId: userId }, { blackId: userId }],
          status: 'FINISHED',
          timeControl: tc,
        },
        select: { result: true, winnerId: true, whiteId: true, blackId: true },
      });

      let wins = 0, losses = 0, draws = 0;
      for (const g of games) {
        const isWhite = g.whiteId === userId;
        if (g.result === 'DRAW' || g.result === 'STALEMATE' || g.result === 'INSUFFICIENT_MATERIAL' || g.result === 'THREEFOLD_REPETITION' || g.result === 'FIFTY_MOVE_RULE') {
          draws++;
        } else if ((g.result === 'WHITE_WINS' && isWhite) || (g.result === 'BLACK_WINS' && !isWhite)) {
          wins++;
        } else {
          losses++;
        }
      }

      return { timeControl: tc, wins, losses, draws, total: games.length };
    })
  );

  // Rating history (últimos 50 jogos)
  const ratingHistory = await prisma.game.findMany({
    where: {
      OR: [{ whiteId: userId }, { blackId: userId }],
      status: 'FINISHED',
      rated: true,
    },
    orderBy: { endedAt: 'asc' },
    take: 50,
    select: {
      endedAt: true,
      timeControl: true,
      result: true,
      winnerId: true,
      whiteId: true,
      blackId: true,
    },
  });

  res.json({ ratings, stats, ratingHistory });
}));

// Atualizar avatar
router.patch('/me/avatar', asyncHandler(async (req, res) => {
  const { avatar } = req.body;
  if (!avatar || avatar.length > 500) {
    throw new ValidationError('Avatar inválido');
  }

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { avatar },
    select: { id: true, username: true, avatar: true },
  });

  res.json({ user });
}));

// Buscar usuários online
router.get('/online/list', asyncHandler(async (req, res) => {
  const users = await prisma.user.findMany({
    where: { isOnline: true, id: { not: req.user.id } },
    select: { id: true, username: true, avatar: true, ratings: true },
    take: 50,
  });

  res.json({ users });
}));

export default router;