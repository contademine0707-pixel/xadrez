import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';

import { prisma } from '../server.js';
import config from '../config/index.js';
import { asyncHandler, ValidationError, ConflictError } from '../middleware/errorHandler.js';

const router = express.Router();

// Gerar tokens
const generateTokens = (userId) => {
  const accessToken = jwt.sign({ userId }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
  const refreshToken = jwt.sign({ userId, type: 'refresh' }, config.jwtSecret, {
    expiresIn: config.refreshTokenExpiresIn,
  });
  return { accessToken, refreshToken };
};

// Salvar sessão
const saveSession = async (userId, token, req) => {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 dias
  return prisma.userSession.create({
    data: {
      userId,
      token,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      expiresAt,
    },
  });
};

// Definir cookie
const setTokenCookie = (res, token) => {
  res.cookie('token', token, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 dias
  });
};

// Register
router.post('/register', asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  // Validação
  if (!email || !username || !password) {
    throw new ValidationError('Email, username e senha são obrigatórios');
  }

  if (username.length < 3 || username.length > 20) {
    throw new ValidationError('Username deve ter entre 3 e 20 caracteres');
  }

  if (!/^[a-zA-Z0-9_]+$/.test(username)) {
    throw new ValidationError('Username só pode conter letras, números e underscore');
  }

  if (password.length < 6) {
    throw new ValidationError('Senha deve ter pelo menos 6 caracteres');
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    throw new ValidationError('Email inválido');
  }

  // Verificar se já existe
  const existingUser = await prisma.user.findFirst({
    where: { OR: [{ email }, { username }] },
  });

  if (existingUser) {
    if (existingUser.email === email) {
      throw new ConflictError('Email já cadastrado');
    }
    throw new ConflictError('Username já está em uso');
  }

  // Hash da senha
  const passwordHash = await bcrypt.hash(password, config.bcryptRounds);

  // Criar usuário
  const user = await prisma.user.create({
    data: {
      email: email.toLowerCase(),
      username,
      passwordHash,
    },
  });

  // Criar ratings iniciais
  await prisma.rating.createMany({
    data: [
      { userId: user.id, type: 'CLASSICAL', rating: config.rating.defaultRating, rd: config.rating.defaultRD, vol: config.rating.defaultVol },
      { userId: user.id, type: 'RAPID', rating: config.rating.defaultRating, rd: config.rating.defaultRD, vol: config.rating.defaultVol },
      { userId: user.id, type: 'BLITZ', rating: config.rating.defaultRating, rd: config.rating.defaultRD, vol: config.rating.defaultVol },
      { userId: user.id, type: 'BULLET', rating: config.rating.defaultRating, rd: config.rating.defaultRD, vol: config.rating.defaultVol },
    ],
  });

  // Gerar tokens
  const { accessToken, refreshToken } = generateTokens(user.id);
  await saveSession(user.id, refreshToken, req);
  setTokenCookie(res, refreshToken);

  // Retornar usuário (sem senha)
  const { passwordHash: _, ...userWithoutPassword } = user;

  res.status(201).json({
    message: 'Conta criada com sucesso',
    user: userWithoutPassword,
    accessToken,
  });
}));

// Login
router.post('/login', asyncHandler(async (req, res) => {
  const { email, username, password } = req.body;

  if ((!email && !username) || !password) {
    throw new ValidationError('Email/username e senha são obrigatórios');
  }

  // Buscar usuário
  const user = await prisma.user.findFirst({
    where: email
      ? { email: email.toLowerCase() }
      : { username },
  });

  if (!user) {
    throw new ValidationError('Credenciais inválidas');
  }

  // Verificar senha
  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    throw new ValidationError('Credenciais inválidas');
  }

  // Atualizar último login
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date(), isOnline: true },
  });

  // Gerar tokens
  const { accessToken, refreshToken } = generateTokens(user.id);
  await saveSession(user.id, refreshToken, req);
  setTokenCookie(res, refreshToken);

  const { passwordHash: _, ...userWithoutPassword } = user;

  res.json({
    message: 'Login realizado com sucesso',
    user: userWithoutPassword,
    accessToken,
  });
}));

// Logout
router.post('/logout', asyncHandler(async (req, res) => {
  if (req.session) {
    await prisma.userSession.delete({ where: { id: req.session.id } });
    await prisma.user.update({
      where: { id: req.user.id },
      data: { isOnline: false },
    });
  }
  res.clearCookie('token');
  res.json({ message: 'Logout realizado com sucesso' });
}));

// Refresh token
router.post('/refresh', asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.token || req.body.refreshToken;

  if (!refreshToken) {
    throw new ValidationError('Refresh token necessário');
  }

  try {
    const decoded = jwt.verify(refreshToken, config.jwtSecret);

    if (decoded.type !== 'refresh') {
      throw new ValidationError('Token inválido');
    }

    const session = await prisma.userSession.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date()) {
      throw new ValidationError('Sessão expirada');
    }

    // Gerar novo access token
    const accessToken = jwt.sign({ userId: session.userId }, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn,
    });

    const { passwordHash: _, ...userWithoutPassword } = session.user;

    res.json({ accessToken, user: userWithoutPassword });
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      res.clearCookie('token');
      throw new ValidationError('Sessão expirada, faça login novamente');
    }
    throw error;
  }
}));

// Me - obter usuário atual
router.get('/me', asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user.id },
    include: {
      ratings: true,
      _count: {
        select: {
          gamesAsWhite: { where: { status: 'FINISHED' } },
          gamesAsBlack: { where: { status: 'FINISHED' } },
        },
      },
    },
  });

  const { passwordHash: _, ...userWithoutPassword } = user;
  res.json({ user: userWithoutPassword });
}));

// Atualizar preferências de tema
router.patch('/preferences', asyncHandler(async (req, res) => {
  const { boardTheme, pieceTheme, boardSize } = req.body;

  const updateData = {};
  if (boardTheme) updateData.boardTheme = boardTheme;
  if (pieceTheme) updateData.pieceTheme = pieceTheme;
  if (boardSize && boardSize >= 300 && boardSize <= 800) updateData.boardSize = boardSize;

  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: updateData,
  });

  const { passwordHash: _, ...userWithoutPassword } = user;
  res.json({ user: userWithoutPassword });
}));

export default router;