import express from 'express';

import config from '../config/index.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { prisma } from '../server.js';

const router = express.Router();

// Listar todos os temas disponíveis
router.get('/', asyncHandler(async (req, res) => {
  // Temas de tabuleiro
  const boards = config.themes.boards.map(t => ({
    id: t.id,
    name: t.name,
    displayName: t.displayName,
    category: 'BOARD',
    previewUrl: t.previewUrl,
    cssVars: t.cssVars,
    isDefault: t.id === 'classic',
  }));

  // Temas de peças
  const pieces = config.themes.pieces.map(t => ({
    id: t.id,
    name: t.name,
    displayName: t.displayName,
    category: 'PIECES',
    previewUrl: t.previewUrl,
    cssVars: t.cssVars,
    isDefault: t.id === 'standard',
  }));

  // Temas personalizados do banco (se houver)
  const customThemes = await prisma.theme.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  });

  res.json({
    boards: [...boards, ...customThemes.filter(t => t.category === 'BOARD')],
    pieces: [...pieces, ...customThemes.filter(t => t.category === 'PIECES')],
  });
}));

// Obter tema específico
router.get('/:category/:id', asyncHandler(async (req, res) => {
  const { category, id } = req.params;

  if (category === 'board') {
    const theme = config.themes.boards.find(t => t.id === id);
    if (!theme) {
      const custom = await prisma.theme.findUnique({ where: { id } });
      if (!custom || custom.category !== 'BOARD') {
        return res.status(404).json({ error: 'Tema não encontrado' });
      }
      return res.json({ theme: custom });
    }
    return res.json({ theme });
  }

  if (category === 'pieces') {
    const theme = config.themes.pieces.find(t => t.id === id);
    if (!theme) {
      const custom = await prisma.theme.findUnique({ where: { id } });
      if (!custom || custom.category !== 'PIECES') {
        return res.status(404).json({ error: 'Tema não encontrado' });
      }
      return res.json({ theme: custom });
    }
    return res.json({ theme });
  }

  res.status(400).json({ error: 'Categoria inválida' });
}));

// URLs das peças por tema (para o frontend)
router.get('/pieces/:theme/assets', asyncHandler(async (req, res) => {
  const { theme } = req.params;

  // Mapear temas para URLs do CDN do Lichess/chessground
  const pieceSets = {
    standard: 'https://lichess1.org/assets/piece/cburnett/{piece}.svg',
    alpha: 'https://lichess1.org/assets/piece/alpha/{piece}.svg',
    merida: 'https://lichess1.org/assets/piece/merida/{piece}.svg',
    cburnett: 'https://lichess1.org/assets/piece/cburnett/{piece}.svg',
    fresca: 'https://lichess1.org/assets/piece/fresca/{piece}.svg',
    reillycraig: 'https://lichess1.org/assets/piece/reillycraig/{piece}.svg',
    tatiana: 'https://lichess1.org/assets/piece/tatiana/{piece}.svg',
    chessnut: 'https://lichess1.org/assets/piece/chessnut/{piece}.svg',
    spatial: 'https://lichess1.org/assets/piece/spatial/{piece}.svg',
    pixel: 'https://lichess1.org/assets/piece/pixel/{piece}.svg',
  };

  const baseUrl = pieceSets[theme] || pieceSets.standard;

  // Gerar URLs para todas as peças
  const pieces = ['wp', 'wn', 'wb', 'wr', 'wq', 'wk', 'bp', 'bn', 'bb', 'br', 'bq', 'bk'];
  const assets = {};
  for (const piece of pieces) {
    assets[piece] = baseUrl.replace('{piece}', piece);
  }

  res.json({ assets, baseUrl });
}));

export default router;