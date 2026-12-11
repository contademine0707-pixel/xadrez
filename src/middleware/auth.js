import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import { prisma } from '../server.js';

export const authMiddleware = async (req, res, next) => {
  try {
    // Pegar token do header Authorization ou cookie
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : req.cookies?.token;

    if (!token) {
      return res.status(401).json({ error: 'Token de autenticação necessário' });
    }

    // Verificar token
    const decoded = jwt.verify(token, config.jwtSecret);

    // Buscar usuário e sessão
    const session = await prisma.userSession.findUnique({
      where: { token },
      include: { user: true },
    });

    if (!session || session.expiresAt < new Date()) {
      return res.status(401).json({ error: 'Sessão expirada ou inválida' });
    }

    // Anexar usuário ao request
    req.user = session.user;
    req.session = session;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Token inválido' });
    }
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expirado' });
    }
    console.error('Erro de autenticação:', error);
    res.status(500).json({ error: 'Erro interno de autenticação' });
  }
};

// Middleware opcional - não falha se não tiver token
export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : req.cookies?.token;

    if (token) {
      const decoded = jwt.verify(token, config.jwtSecret);
      const session = await prisma.userSession.findUnique({
        where: { token },
        include: { user: true },
      });

      if (session && session.expiresAt > new Date()) {
        req.user = session.user;
        req.session = session;
      }
    }
    next();
  } catch {
    // Ignorar erros, continuar sem usuário
    next();
  }
};

// Verificar se usuário é dono do recurso
export const requireOwnership = (getResourceUserId) => {
  return async (req, res, next) => {
    try {
      const resourceUserId = await getResourceUserId(req);
      if (resourceUserId !== req.user.id) {
        return res.status(403).json({ error: 'Acesso negado' });
      }
      next();
    } catch (error) {
      res.status(500).json({ error: 'Erro ao verificar permissão' });
    }
  };
};