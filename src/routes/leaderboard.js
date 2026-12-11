import express from 'express';

import { prisma } from '../server.js';
import { asyncHandler, ValidationError } from '../middleware/errorHandler.js';

const router = express.Router();

// Leaderboard por tipo de rating
router.get('/:type', asyncHandler(async (req, res) => {
  const { type } = req.params;
  const { limit = 50, offset = 0 } = req.query;

  const validTypes = ['CLASSICAL', 'RAPID', 'BLITZ', 'BULLET'];
  if (!validTypes.includes(type)) {
    throw new ValidationError('Tipo de rating inválido');
  }

  const ratings = await prisma.rating.findMany({
    where: { type },
    include: {
      user: {
        select: { id: true, username: true, avatar: true, createdAt: true },
      },
    },
    orderBy: { rating: 'desc' },
    take: Math.min(parseInt(limit), 100),
    skip: parseInt(offset),
  });

  const total = await prisma.rating.count({ where: { type } });

  // Adicionar posição
  const leaderboard = ratings.map((r, i) => ({
    rank: parseInt(offset) + i + 1,
    user: r.user,
    rating: r.rating,
    rd: r.rd,
    gamesPlayed: r.gamesPlayed,
  }));

  res.json({ leaderboard, total, type });
}));

// Leaderboard geral (melhor rating entre todos os tipos)
router.get('/', asyncHandler(async (req, res) => {
  const { limit = 50, offset = 0 } = req.query;

  // Buscar melhor rating de cada usuário
  const ratings = await prisma.rating.findMany({
    include: {
      user: {
        select: { id: true, username: true, avatar: true },
      },
    },
    orderBy: { rating: 'desc' },
    take: 500, // Pegar mais para agrupar por usuário
  });

  // Agrupar por usuário, pegar o melhor rating
  const userBest = new Map();
  for (const r of ratings) {
    const existing = userBest.get(r.userId);
    if (!existing || r.rating > existing.rating) {
      userBest.set(r.userId, {
        user: r.user,
        bestRating: r.rating,
        bestType: r.type,
        totalGames: (existing?.totalGames || 0) + r.gamesPlayed,
      });
    } else {
      existing.totalGames += r.gamesPlayed;
    }
  }

  const leaderboard = Array.from(userBest.values())
    .sort((a, b) => b.bestRating - a.bestRating)
    .slice(parseInt(offset), parseInt(offset) + parseInt(limit))
    .map((r, i) => ({
      rank: parseInt(offset) + i + 1,
      ...r,
    }));

  res.json({ leaderboard, total: userBest.size });
}));

// Estatísticas globais
router.get('/stats/global', asyncHandler(async (req, res) => {
  const [totalUsers, totalGames, onlineUsers] = await Promise.all([
    prisma.user.count(),
    prisma.game.count({ where: { status: 'FINISHED' } }),
    prisma.user.count({ where: { isOnline: true } }),
  ]);

  // Distribuição de ratings
  const ratingDistribution = await Promise.all(
    ['CLASSICAL', 'RAPID', 'BLITZ', 'BULLET'].map(async (type) => {
      const ratings = await prisma.rating.findMany({
        where: { type },
        select: { rating: true },
      });

      const ranges = {
        '0-1000': 0, '1000-1200': 0, '1200-1400': 0, '1400-1600': 0,
        '1600-1800': 0, '1800-2000': 0, '2000-2200': 0, '2200+': 0,
      };

      for (const r of ratings) {
        if (r.rating < 1000) ranges['0-1000']++;
        else if (r.rating < 1200) ranges['1000-1200']++;
        else if (r.rating < 1400) ranges['1200-1400']++;
        else if (r.rating < 1600) ranges['1400-1600']++;
        else if (r.rating < 1800) ranges['1600-1800']++;
        else if (r.rating < 2000) ranges['1800-2000']++;
        else if (r.rating < 2200) ranges['2000-2200']++;
        else ranges['2200+']++;
      }

      return { type, distribution: ranges };
    })
  );

  res.json({
    totalUsers,
    totalGames,
    onlineUsers,
    ratingDistribution,
  });
}));

export default router;