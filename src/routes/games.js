import express from 'express';
import { v4 as uuidv4 } from 'uuid';

import { prisma } from '../server.js';
import GameService from '../services/game.js';
import { asyncHandler, ValidationError, NotFoundError } from '../middleware/errorHandler.js';

const router = express.Router();

// Criar desafio
router.post('/challenge', asyncHandler(async (req, res) => {
  const { challengedId, timeControl, initialTime, increment, rated = true } = req.body;

  if (!challengedId || !timeControl || !initialTime) {
    throw new ValidationError('Parâmetros obrigatórios: challengedId, timeControl, initialTime');
  }

  if (challengedId === req.user.id) {
    throw new ValidationError('Não pode desafiar a si mesmo');
  }

  const challenged = await prisma.user.findUnique({ where: { id: challengedId } });
  if (!challenged) throw new NotFoundError('Usuário');

  // Verificar se já tem desafio pendente
  const existingChallenge = await prisma.challenge.findFirst({
    where: {
      OR: [
        { challengerId: req.user.id, challengedId, status: 'PENDING' },
        { challengerId: challengedId, challengedId: req.user.id, status: 'PENDING' },
      ],
    },
  });

  if (existingChallenge) {
    throw new ValidationError('Já existe um desafio pendente entre vocês');
  }

  // Criar desafio (expira em 2 minutos)
  const expiresAt = new Date(Date.now() + 2 * 60 * 1000);
  const challenge = await prisma.challenge.create({
    data: {
      challengerId: req.user.id,
      challengedId,
      timeControl,
      initialTime: parseInt(initialTime),
      increment: parseInt(increment) || 0,
      rated,
      expiresAt,
    },
    include: {
      challenger: { select: { id: true, username: true, avatar: true } },
      challenged: { select: { id: true, username: true, avatar: true } },
    },
  });

  res.status(201).json({ challenge });
}));

// Listar desafios recebidos
router.get('/challenges', asyncHandler(async (req, res) => {
  const challenges = await prisma.challenge.findMany({
    where: { challengedId: req.user.id, status: 'PENDING' },
    include: {
      challenger: { select: { id: true, username: true, avatar: true, ratings: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.json({ challenges });
}));

// Aceitar desafio
router.post('/challenges/:id/accept', asyncHandler(async (req, res) => {
  const challenge = await prisma.challenge.findUnique({
    where: { id: req.params.id },
    include: { challenger: true, challenged: true },
  });

  if (!challenge) throw new NotFoundError('Desafio');
  if (challenge.challengedId !== req.user.id) throw new ValidationError('Não é seu desafio');
  if (challenge.status !== 'PENDING') throw new ValidationError('Desafio não está pendente');
  if (challenge.expiresAt < new Date()) throw new ValidationError('Desafio expirado');

  // Criar partida
  const game = await GameService.createGame(
    challenge.challengerId,
    challenge.challengedId,
    challenge.timeControl,
    challenge.initialTime,
    challenge.increment,
    challenge.rated
  );

  // Atualizar desafio
  await prisma.challenge.update({
    where: { id: challenge.id },
    data: { status: 'ACCEPTED', respondedAt: new Date(), gameId: game.id },
  });

  res.json({ game });
}));

// Recusar desafio
router.post('/challenges/:id/decline', asyncHandler(async (req, res) => {
  const challenge = await prisma.challenge.findUnique({ where: { id: req.params.id } });

  if (!challenge) throw new NotFoundError('Desafio');
  if (challenge.challengedId !== req.user.id) throw new ValidationError('Não é seu desafio');
  if (challenge.status !== 'PENDING') throw new ValidationError('Desafio não está pendente');

  await prisma.challenge.update({
    where: { id: challenge.id },
    data: { status: 'DECLINED', respondedAt: new Date() },
  });

  res.json({ success: true });
}));

// Cancelar desafio próprio
router.post('/challenges/:id/cancel', asyncHandler(async (req, res) => {
  const challenge = await prisma.challenge.findUnique({ where: { id: req.params.id } });

  if (!challenge) throw new NotFoundError('Desafio');
  if (challenge.challengerId !== req.user.id) throw new ValidationError('Não é seu desafio');
  if (challenge.status !== 'PENDING') throw new ValidationError('Desafio não está pendente');

  await prisma.challenge.update({
    where: { id: challenge.id },
    data: { status: 'CANCELLED', respondedAt: new Date() },
  });

  res.json({ success: true });
}));

// Obter estado da partida
router.get('/:id', asyncHandler(async (req, res) => {
  const gameState = await GameService.getGameState(req.params.id, req.user.id);
  if (!gameState) throw new NotFoundError('Partida');
  res.json({ game: gameState });
}));

// Fazer movimento
router.post('/:id/move', asyncHandler(async (req, res) => {
  const { move } = req.body;
  if (!move) throw new ValidationError('Movimento é obrigatório');

  const result = await GameService.makeMove(req.params.id, req.user.id, move);
  res.json(result);
}));

// Oferecer empate
router.post('/:id/draw', asyncHandler(async (req, res) => {
  const result = await GameService.offerDraw(req.params.id, req.user.id);
  res.json(result);
}));

// Aceitar empate
router.post('/:id/draw/accept', asyncHandler(async (req, res) => {
  const result = await GameService.acceptDraw(req.params.id, req.user.id);
  res.json({ game: result });
}));

// Desistir
router.post('/:id/resign', asyncHandler(async (req, res) => {
  const result = await GameService.resign(req.params.id, req.user.id);
  res.json({ game: result });
}));

// Abortar
router.post('/:id/abort', asyncHandler(async (req, res) => {
  const result = await GameService.abort(req.params.id, req.user.id);
  res.json(result);
}));

// Listar partidas do usuário
router.get('/', asyncHandler(async (req, res) => {
  const { status, limit = 20, offset = 0 } = req.query;
  const result = await GameService.getUserGames(req.user.id, {
    status,
    limit: parseInt(limit),
    offset: parseInt(offset),
  });
  res.json(result);
}));

// Partidas ativas
router.get('/active', asyncHandler(async (req, res) => {
  const games = await GameService.getActiveGames(req.user.id);
  res.json({ games });
}));

export default router;