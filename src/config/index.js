import dotenv from 'dotenv';
dotenv.config();

export const config = {
  // Servidor
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',

  // Database
  databaseUrl: process.env.DATABASE_URL,

  // JWT
  jwtSecret: process.env.JWT_SECRET || 'your-super-secret-jwt-key-change-in-production',
  jwtExpiresIn: '7d',
  refreshTokenExpiresIn: '30d',

  // Bcrypt
  bcryptRounds: 12,

  // Rate limiting
  rateLimit: {
    windowMs: 15 * 60 * 1000, // 15 minutos
    maxRequests: 100,
    authMaxRequests: 10, // Mais restritivo para auth
  },

  // Socket.io
  socket: {
    pingTimeout: 60000,
    pingInterval: 25000,
  },

  // Game settings
  game: {
    maxGamesPerUser: 5,
    abortTimeout: 30000, // 30 segundos para abortar partida sem movimentos
    drawOfferCooldown: 10000, // 10 segundos entre ofertas de empate
  },

  // Rating
  rating: {
    defaultRating: 1200,
    defaultRD: 350,
    defaultVol: 0.06,
    kFactor: {
      CLASSICAL: 20,
      RAPID: 25,
      BLITZ: 30,
      BULLET: 40,
    },
  },

  // Themes
  themes: {
    boards: [
      { id: 'classic', name: 'Clássico', displayName: 'Clássico Madeira', cssVars: { '--board-light': '#f0d9b5', '--board-dark': '#b58863', '--board-border': '#8b7355' } },
      { id: 'green', name: 'Verde', displayName: 'Verde Tournament', cssVars: { '--board-light': '#eeeed2', '--board-dark': '#769656', '--board-border': '#587643' } },
      { id: 'blue', name: 'Azul', displayName: 'Azul Moderno', cssVars: { '--board-light': '#dee3e6', '--board-dark': '#8ca2ad', '--board-border': '#6b8a9a' } },
      { id: 'brown', name: 'Marrom', displayName: 'Marrom Quente', cssVars: { '--board-light': '#f5e6cc', '--board-dark': '#c9a880', '--board-border': '#a68b66' } },
      { id: 'gray', name: 'Cinza', displayName: 'Cinza Neutro', cssVars: { '--board-light': '#e8e8e8', '--board-dark': '#a0a0a0', '--board-border': '#888888' } },
      { id: 'dark', name: 'Escuro', displayName: 'Modo Escuro', cssVars: { '--board-light': '#2d2d2d', '--board-dark': '#1a1a1a', '--board-border': '#444444' } },
      { id: 'purple', name: 'Roxo', displayName: 'Roxo Elegante', cssVars: { '--board-light': '#e8d5e8', '--board-dark': '#a57aa5', '--board-border': '#886088' } },
      { id: 'ocean', name: 'Oceano', displayName: 'Azul Oceano', cssVars: { '--board-light': '#a8d0e6', '--board-dark': '#4a90a4', '--board-border': '#357285' } },
    ],
    pieces: [
      { id: 'standard', name: 'Standard', displayName: 'Padrão (Staunton)', cssVars: {} },
      { id: 'alpha', name: 'Alpha', displayName: 'Alpha (Lichess)', cssVars: {} },
      { id: 'merida', name: 'Merida', displayName: 'Mérida', cssVars: {} },
      { id: 'cburnett', name: 'Cburnett', displayName: 'Cburnett (Wikimedia)', cssVars: {} },
      { id: 'fresca', name: 'Fresca', displayName: 'Fresca', cssVars: {} },
      { id: 'reillycraig', name: 'ReillyCraig', displayName: 'Reilly Craig', cssVars: {} },
      { id: 'tatiana', name: 'Tatiana', displayName: 'Tatiana', cssVars: {} },
      { id: 'chessnut', name: 'Chessnut', displayName: 'Chessnut', cssVars: {} },
      { id: 'spatial', name: 'Spatial', displayName: 'Spatial 3D', cssVars: {} },
      { id: 'pixel', name: 'Pixel', displayName: 'Pixel Art', cssVars: {} },
    ],
  },
};

export default config;