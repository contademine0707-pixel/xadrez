/**
 * Prisma Seed Script
 * Run with: npm run db:seed
 * Or: npx prisma db seed
 */

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Clean existing data (optional - comment out for production)
  // await cleanDatabase();

  // Create demo users
  const passwordHash = await bcrypt.hash('demo123', 12);

  const users = await Promise.all([
    createUser('magnus', 'magnus@chess.com', 'Magnus Carlsen', 2850),
    createUser('hikaru', 'hikaru@chess.com', 'Hikaru Nakamura', 2800),
    createUser('fabiano', 'fabiano@chess.com', 'Fabiano Caruana', 2780),
    createUser('ding', 'ding@chess.com', 'Ding Liren', 2770),
    createUser('alireza', 'alireza@chess.com', 'Alireza Firouzja', 2750),
    createUser('ian', 'ian@chess.com', 'Ian Nepomniachtchi', 2740),
    createUser('wesley', 'wesley@chess.com', 'Wesley So', 2730),
    createUser('anish', 'anish@chess.com', 'Anish Giri', 2720),
    createUser('demo', 'demo@chess.com', 'Demo Player', 1200),
    createUser('test', 'test@chess.com', 'Test User', 1200),
  ]);

  console.log(`✅ Created ${users.length} users`);

  // Create ratings for each user
  for (const user of users) {
    await createRatings(user.id, user.rating);
  }

  console.log('✅ Created ratings for all users');

  // Create some sample games
  await createSampleGames(users);

  console.log('✅ Created sample games');

  // Create default themes
  await createDefaultThemes();

  console.log('✅ Created default themes');

  console.log('🎉 Seed completed successfully!');
}

async function createUser(username, email, displayName, baseRating) {
  const user = await prisma.user.upsert({
    where: { username },
    update: {},
    create: {
      username,
      email,
      passwordHash: await bcrypt.hash('demo123', 12),
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${username}`,
    },
  });

  // Store base rating for later use
  user.rating = baseRating;
  return user;
}

async function createRatings(userId, baseRating) {
  const variations = {
    CLASSICAL: baseRating,
    RAPID: baseRating - 50,
    BLITZ: baseRating - 100,
    BULLET: baseRating - 150,
  };

  for (const [type, rating] of Object.entries(variations)) {
    await prisma.rating.upsert({
      where: { userId_type: { userId, type } },
      update: { rating: Math.max(100, rating) },
      create: {
        userId,
        type,
        rating: Math.max(100, rating),
        rd: 350,
        vol: 0.06,
        gamesPlayed: Math.floor(Math.random() * 100),
      },
    });
  }
}

async function createSampleGames(users) {
  const timeControls = ['CLASSICAL', 'RAPID', 'BLITZ', 'BULLET'];
  const results = ['WHITE_WINS', 'BLACK_WINS', 'DRAW'];

  for (let i = 0; i < 20; i++) {
    const white = users[Math.floor(Math.random() * users.length)];
    let black = users[Math.floor(Math.random() * users.length)];
    while (black.id === white.id) {
      black = users[Math.floor(Math.random() * users.length)];
    }

    const timeControl = timeControls[Math.floor(Math.random() * timeControls.length)];
    const initialTime = timeControl === 'BULLET' ? 60 : timeControl === 'BLITZ' ? 180 : timeControl === 'RAPID' ? 600 : 1800;
    const result = results[Math.floor(Math.random() * results.length)];

    await prisma.game.create({
      data: {
        whiteId: white.id,
        blackId: black.id,
        timeControl,
        initialTime,
        increment: timeControl === 'BULLET' ? 0 : timeControl === 'BLITZ' ? 2 : 5,
        status: 'FINISHED',
        result,
        winnerId: result === 'WHITE_WINS' ? white.id : result === 'BLACK_WINS' ? black.id : null,
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        pgn: generateSamplePGN(result),
        moves: generateSampleMoves(),
        startedAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
        endedAt: new Date(),
        rated: true,
      },
    });
  }
}

function generateSamplePGN(result) {
  const openings = [
    '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7',
    '1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 7. Bh4 b6 8. cxd5 Nxd5 9. Bxe7 Qxe7 10. Nxd5 exd5',
    '1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7',
  ];

  const opening = openings[Math.floor(Math.random() * openings.length)];
  let resultStr = '1/2-1/2';
  if (result === 'WHITE_WINS') resultStr = '1-0';
  else if (result === 'BLACK_WINS') resultStr = '0-1';

  return `${opening} ${resultStr}`;
}

function generateSampleMoves() {
  const moves = [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7',
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5 Nxd5 Bxe7 Qxe7 Nxd5 exd5',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3 Be7 Qd2 O-O O-O-O Nbd7',
  ];
  return moves[Math.floor(Math.random() * moves.length)];
}

async function createDefaultThemes() {
  const themes = [
    // Board themes
    { name: 'classic', displayName: 'Clássico Madeira', category: 'BOARD', cssVars: { '--board-light': '#f0d9b5', '--board-dark': '#b58863', '--board-border': '#8b7355' }, isDefault: true, sortOrder: 0 },
    { name: 'green', displayName: 'Verde Tournament', category: 'BOARD', cssVars: { '--board-light': '#eeeed2', '--board-dark': '#769656', '--board-border': '#587643' }, sortOrder: 1 },
    { name: 'blue', displayName: 'Azul Moderno', category: 'BOARD', cssVars: { '--board-light': '#dee3e6', '--board-dark': '#8ca2ad', '--board-border': '#6b8a9a' }, sortOrder: 2 },
    { name: 'brown', displayName: 'Marrom Quente', category: 'BOARD', cssVars: { '--board-light': '#f5e6cc', '--board-dark': '#c9a880', '--board-border': '#a68b66' }, sortOrder: 3 },
    { name: 'dark', displayName: 'Modo Escuro', category: 'BOARD', cssVars: { '--board-light': '#2d2d2d', '--board-dark': '#1a1a1a', '--board-border': '#444444' }, sortOrder: 4 },

    // Piece themes (stored as reference, actual pieces loaded from CDN)
    { name: 'standard', displayName: 'Padrão (Staunton)', category: 'PIECES', cssVars: {}, isDefault: true, sortOrder: 0 },
    { name: 'alpha', displayName: 'Alpha (Lichess)', category: 'PIECES', cssVars: {}, sortOrder: 1 },
    { name: 'merida', displayName: 'Mérida', category: 'PIECES', cssVars: {}, sortOrder: 2 },
    { name: 'cburnett', displayName: 'Cburnett (Wikimedia)', category: 'PIECES', cssVars: {}, sortOrder: 3 },
    { name: 'fresca', displayName: 'Fresca', category: 'PIECES', cssVars: {}, sortOrder: 4 },
  ];

  for (const theme of themes) {
    await prisma.theme.upsert({
      where: { name: theme.name },
      update: {},
      create: theme,
    });
  }
}

async function cleanDatabase() {
  console.log('🧹 Cleaning database...');
  await prisma.game.deleteMany();
  await prisma.challenge.deleteMany();
  await prisma.rating.deleteMany();
  await prisma.userSession.deleteMany();
  await prisma.user.deleteMany();
  await prisma.theme.deleteMany();
}

main()
  .catch((e) => {
    console.error('❌ Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });