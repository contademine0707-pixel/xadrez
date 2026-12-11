import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';

import config from './config/index.js';
import { PrismaClient } from '@prisma/client';
import authRoutes from './routes/auth.js';
import gameRoutes from './routes/games.js';
import userRoutes from './routes/users.js';
import themeRoutes from './routes/themes.js';
import leaderboardRoutes from './routes/leaderboard.js';
import { setupSocketHandlers } from './socket/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { authMiddleware } from './middleware/auth.js';

export const prisma = new PrismaClient({
  log: config.nodeEnv === 'development' ? ['query', 'error', 'warn'] : ['error'],
});

const app = express();
const httpServer = createServer(app);

// Socket.io setup
export const io = new Server(httpServer, {
  cors: {
    origin: config.frontendUrl,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingTimeout: config.socket.pingTimeout,
  pingInterval: config.socket.pingInterval,
});

// Middleware
app.use(helmet({
  contentSecurityPolicy: false, // Permitir inline scripts para desenvolvimento
  crossOriginEmbedderPolicy: false,
}));
app.use(compression());
app.use(morgan(config.nodeEnv === 'development' ? 'dev' : 'combined'));
app.use(cors({
  origin: config.frontendUrl,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: { error: 'Muitas requisições, tente novamente mais tarde' },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Auth rate limiting (mais restritivo)
const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMaxRequests,
  message: { error: 'Muitas tentativas de login, tente novamente em 15 minutos' },
});
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Static files
app.use(express.static('public'));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/games', authMiddleware, gameRoutes);
app.use('/api/users', authMiddleware, userRoutes);
app.use('/api/themes', themeRoutes);
app.use('/api/leaderboard', leaderboardRoutes);

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Cliente conectado: ${socket.id}`);
  setupSocketHandlers(socket, io);
});

// SPA fallback - serve index.html para rotas não-API
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/health')) {
    return next();
  }
  res.sendFile('index.html', { root: 'public' });
});

// Error handler
app.use(errorHandler);

// Graceful shutdown
const shutdown = async (signal) => {
  console.log(`${signal} recebido, fechando servidor...`);
  httpServer.close(async () => {
    await prisma.$disconnect();
    console.log('Servidor fechado');
    process.exit(0);
  });

  // Force close after 10s
  setTimeout(() => {
    console.log('Forçando fechamento...');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Start server
httpServer.listen(config.port, () => {
  console.log(`
╔═══════════════════════════════════════════════════════════╗
║  ♟  Chess Online Server                                  ║
║  🚀 Rodando na porta ${config.port}                               ║
║  🌍 Ambiente: ${config.nodeEnv}                                  ║
║  🔗 Frontend: ${config.frontendUrl}                          ║
╚═══════════════════════════════════════════════════════════╝
  `);
});

export { app, httpServer };