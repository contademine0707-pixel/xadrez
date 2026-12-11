/* ========================================
   Chess Online - Main Application
   ======================================== */

import { Chess } from 'chess.js';

// ========================================
// Configuration & State
// ========================================

const API_BASE = '/api';
const SOCKET_URL = window.location.origin;

let state = {
  user: null,
  token: null,
  socket: null,
  currentView: 'lobby',
  currentGameId: null,
  gameState: null,
  chess: null,
  boardOrientation: 'white',
  selectedSquare: null,
  legalMoves: [],
  premove: null,
  themes: { boards: [], pieces: [] },
  userPreferences: { boardTheme: 'classic', pieceTheme: 'standard', boardSize: 480 },
  onlineUsers: [],
  pendingChallenges: [],
  activeGames: [],
  leaderboard: { type: 'CLASSICAL', page: 0 },
  matchmaking: false,
  soundEnabled: true,
};

// Audio
const sounds = {
  move: new Audio('https://lichess1.org/assets/sound/move.wav'),
  capture: new Audio('https://lichess1.org/assets/sound/capture.wav'),
  check: new Audio('https://lichess1.org/assets/sound/check.wav'),
  gameStart: new Audio('https://lichess1.org/assets/sound/game-start.wav'),
  gameEnd: new Audio('https://lichess1.org/assets/sound/game-end.wav'),
  notify: new Audio('https://lichess1.org/assets/sound/notify.wav'),
  tenSeconds: new Audio('https://lichess1.org/assets/sound/ten-seconds.wav'),
};

// ========================================
// Utility Functions
// ========================================

const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

const show = (el) => el?.classList.remove('hidden');
const hide = (el) => el?.classList.add('hidden');
const toggle = (el, force) => el?.classList.toggle('hidden', force);

const formatTime = (seconds) => {
  if (seconds < 0) seconds = 0;
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const formatDate = (dateStr) => {
  const date = new Date(dateStr);
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatDateTime = (dateStr) => {
  const date = new Date(dateStr);
  return date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

const playSound = (name) => {
  if (state.soundEnabled && sounds[name]) {
    sounds[name].currentTime = 0;
    sounds[name].play().catch(() => {});
  }
};

const showToast = (message, type = 'info') => {
  const container = $('#toast-container');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icons = { success: '✓', error: '✕', warning: '⚠', info: 'ℹ' };
  toast.innerHTML = `
    <span class="toast-icon">${icons[type]}</span>
    <span class="toast-message">${message}</span>
    <button class="toast-close">&times;</button>
  `;
  toast.querySelector('.toast-close').onclick = () => toast.remove();
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 5000);
};

// ========================================
// API Functions
// ========================================

async function api(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.error || 'Erro na requisição');
    error.code = data.code;
    error.status = res.status;
    error.details = data.details;
    throw error;
  }

  return data;
}

// ========================================
// Authentication
// ========================================

async function initAuth() {
  // Check for existing token in localStorage
  const savedToken = localStorage.getItem('chess_token');
  const savedUser = localStorage.getItem('chess_user');

  if (savedToken && savedUser) {
    state.token = savedToken;
    state.user = JSON.parse(savedUser);

    // Verify token with /auth/me
    try {
      const data = await api('/auth/me');
      state.user = data.user;
      localStorage.setItem('chess_user', JSON.stringify(state.user));
      return true;
    } catch (e) {
      // Token invalid, clear
      localStorage.removeItem('chess_token');
      localStorage.removeItem('chess_user');
      state.token = null;
      state.user = null;
    }
  }
  return false;
}

function setAuth(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('chess_token', token);
  localStorage.setItem('chess_user', JSON.stringify(user));
}

function clearAuth() {
  state.token = null;
  state.user = null;
  localStorage.removeItem('chess_token');
  localStorage.removeItem('chess_user');
}

// ========================================
// Socket Connection
// ========================================

function connectSocket() {
  if (state.socket?.connected) return;

  // Import socket.io-client dynamically
  import('socket.io-client').then(({ io }) => {
    state.socket = io(SOCKET_URL, {
      auth: { token: state.token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    state.socket.on('connect', () => {
      console.log('Socket connected:', state.socket.id);
      // Re-authenticate
      state.socket.emit('auth', state.token);
    });

    state.socket.on('disconnect', (reason) => {
      console.log('Socket disconnected:', reason);
    });

    state.socket.on('auth_success', (data) => {
      console.log('Socket auth success');
      state.user = data.user;
      localStorage.setItem('chess_user', JSON.stringify(data.user));
      updateUserUI();
      loadOnlineUsers();
      loadPendingChallenges(data.challenges || []);
      loadActiveGames();
      loadUserStats();
    });

    state.socket.on('auth_error', (data) => {
      console.error('Socket auth error:', data.message);
      showToast(data.message, 'error');
    });

    // Game events
    state.socket.on('game_state', (gameState) => {
      handleGameState(gameState);
    });

    state.socket.on('move_made', (data) => {
      handleMoveMade(data);
    });

    state.socket.on('game_over', (gameState) => {
      handleGameOver(gameState);
    });

    state.socket.on('opponent_connected', () => {
      showToast('Oponente conectou', 'info');
    });

    state.socket.on('opponent_disconnected', () => {
      showToast('Oponente desconectou', 'warning');
    });

    state.socket.on('draw_offered', (data) => {
      showDrawOfferModal(data.from);
    });

    state.socket.on('chat_message', (data) => {
      addChatMessage(data);
    });

    // Challenge events
    state.socket.on('challenge_received', (challenge) => {
      showChallengeModal(challenge);
    });

    state.socket.on('challenge_accepted', (data) => {
      hideModal('#challenge-modal');
      navigateToGame(data.game.id);
    });

    state.socket.on('challenge_declined', () => {
      showToast('Desafio recusado', 'info');
    });

    state.socket.on('challenge_sent', (challenge) => {
      showToast('Desafio enviado!', 'success');
    });

    // User presence
    state.socket.on('user_online', (data) => {
      updateOnlineUser(data.userId, data.username, true);
    });

    state.socket.on('user_offline', (data) => {
      updateOnlineUser(data.userId, null, false);
    });

    // Matchmaking
    state.socket.on('match_found', (data) => {
      state.matchmaking = false;
      hideModal('#matchmaking-modal');
      navigateToGame(data.game.id);
    });

    state.socket.on('error', (data) => {
      showToast(data.message, 'error');
    });
  }).catch(err => {
    console.error('Failed to load socket.io-client:', err);
  });
}

function disconnectSocket() {
  if (state.socket) {
    state.socket.disconnect();
    state.socket = null;
  }
}

// ========================================
// View Navigation
// ========================================

function navigate(view) {
  // Hide all views
  $$('.view').forEach(v => hide(v));
  $$('.nav-btn').forEach(b => b.classList.remove('active'));

  // Show target view
  const targetView = $(`#view-${view}`);
  const targetBtn = $(`.nav-btn[data-view="${view}"]`);

  if (targetView) {
    show(targetView);
    targetBtn?.classList.add('active');
    state.currentView = view;

    // View-specific initialization
    switch (view) {
      case 'leaderboard':
        loadLeaderboard();
        break;
      case 'profile':
        loadProfile();
        break;
      case 'settings':
        loadSettings();
        break;
    }
  }
}

function navigateToGame(gameId) {
  state.currentGameId = gameId;
  navigate('game');
  joinGame(gameId);
}

// ========================================
// UI Updates
// ========================================

function updateUserUI() {
  if (!state.user) return;

  $('#user-avatar').src = state.user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${state.user.username}`;
  $('#user-username').textContent = state.user.username;
  $('#user-rating').textContent = getBestRating();

  // Dropdown
  $('#dd-avatar').src = $('#user-avatar').src;
  $('#dd-username').textContent = state.user.username;
  $('#dd-email').textContent = state.user.email;
}

function getBestRating() {
  if (!state.user?.ratings) return 1200;
  return Math.max(...state.user.ratings.map(r => r.rating));
}

function updateOnlineUsers(users) {
  state.onlineUsers = users.filter(u => u.id !== state.user?.id);
  renderOnlineUsers();
}

function renderOnlineUsers() {
  const list = $('#online-users');
  const countEl = $('#online-count');

  countEl.textContent = state.onlineUsers.length;

  if (state.onlineUsers.length === 0) {
    list.innerHTML = '<li class="empty-state">Nenhum jogador online</li>';
    return;
  }

  list.innerHTML = state.onlineUsers.map(user => {
    const rating = user.ratings?.find(r => r.type === 'BLITZ')?.rating || 1200;
    return `
      <li class="user-list-item" data-user-id="${user.id}">
        <img src="${user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.username}`}" alt="">
        <div class="user-list-info">
          <div class="user-list-name">${user.username}</div>
          <div class="user-list-rating">${rating} • ${user.ratings?.[0]?.type || 'Blitz'}</div>
        </div>
        <span class="user-list-status"></span>
      </li>
    `;
  }).join('');

  // Add click handlers
  $$('.user-list-item', list).forEach(item => {
    item.onclick = () => selectOpponent(item.dataset.userId);
  });

  // Update challenge opponent select
  updateChallengeOpponentSelect();
}

function updateOnlineUser(userId, username, online) {
  const index = state.onlineUsers.findIndex(u => u.id === userId);
  if (online && username) {
    if (index === -1) {
      state.onlineUsers.push({ id: userId, username, ratings: [] });
    }
  } else if (!online && index !== -1) {
    state.onlineUsers.splice(index, 1);
  }
  renderOnlineUsers();
}

function updateChallengeOpponentSelect() {
  const select = $('#challenge-opponent');
  if (!select) return;

  const currentValue = select.value;
  select.innerHTML = '<option value="">Selecione um jogador online</option>' +
    state.onlineUsers.map(u => `<option value="${u.id}">${u.username}</option>`).join('');
  select.value = currentValue;
}

function loadPendingChallenges(challenges) {
  state.pendingChallenges = challenges;
  renderPendingChallenges();
}

function renderPendingChallenges() {
  const list = $('#pending-challenges');

  if (state.pendingChallenges.length === 0) {
    list.innerHTML = '<li class="empty-state">Nenhum desafio pendente</li>';
    return;
  }

  list.innerHTML = state.pendingChallenges.map(c => `
    <li class="challenge-item">
      <div class="challenge-info">
        <img src="${c.challenger.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${c.challenger.username}`}" alt="">
        <div class="challenge-details">
          <strong>${c.challenger.username}</strong>
          <small>${c.timeControl} • ${formatTime(c.initialTime)}+${c.increment} ${c.rated ? '• Ranqueada' : '• Casual'}</small>
        </div>
      </div>
      <div class="challenge-actions">
        <button class="btn btn-danger btn-sm" onclick="declineChallenge('${c.id}')">Recusar</button>
        <button class="btn btn-primary btn-sm" onclick="acceptChallenge('${c.id}')">Aceitar</button>
      </div>
    </li>
  `).join('');
}

function loadActiveGames() {
  api('/games/active').then(data => {
    state.activeGames = data.games;
    renderActiveGames();
  }).catch(err => console.error('Failed to load active games:', err));
}

function renderActiveGames() {
  const list = $('#active-games');

  if (state.activeGames.length === 0) {
    list.innerHTML = '<li class="empty-state">Nenhuma partida ativa</li>';
    return;
  }

  list.innerHTML = state.activeGames.map(g => {
    const isWhite = g.whiteId === state.user.id;
    const opponent = isWhite ? g.black : g.white;
    const myColor = isWhite ? 'Brancas' : 'Pretas';
    return `
      <li class="game-list-item" onclick="navigateToGame('${g.id}')">
        <div class="game-list-info">
          <img class="game-list-avatar" src="${opponent.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${opponent.username}`}" alt="">
          <span class="game-list-players">vs ${opponent.username} (${myColor})</span>
        </div>
        <span class="game-list-time">${g.timeControl} ${formatTime(g.whiteTimeLeft || g.initialTime)}</span>
      </li>
    `;
  }).join('');
}

async function loadUserStats() {
  try {
    const data = await api('/users/me/stats');
    state.user.ratings = data.ratings;
    updateUserUI();
    renderUserStats(data.ratings);
    renderDetailedStats(data.stats);
    renderRatingHistory(data.ratingHistory);
  } catch (err) {
    console.error('Failed to load user stats:', err);
  }
}

function renderUserStats(ratings) {
  const types = ['CLASSICAL', 'RAPID', 'BLITZ', 'BULLET'];
  types.forEach(type => {
    const rating = ratings.find(r => r.type === type);
    const el = $(`#stat-${type.toLowerCase()}`);
    if (el && rating) el.textContent = rating.rating;
  });
}

function renderDetailedStats(stats) {
  const container = $('#detailed-stats');
  if (!container) return;

  container.innerHTML = stats.map(s => `
    <div class="stat-detail">
      <h4>${s.timeControl}</h4>
      <div class="stat-detail-values">
        <span>V: <span class="stat-detail-wins">${s.wins}</span></span>
        <span>D: <span class="stat-detail-losses">${s.losses}</span></span>
        <span>E: <span class="stat-detail-draws">${s.draws}</span></span>
        <span>Total: ${s.total}</span>
      </div>
    </div>
  `).join('');
}

function renderRatingHistory(history) {
  const canvas = $('#rating-chart');
  if (!canvas || !history.length) return;

  const ctx = canvas.getContext('2d');
  const width = canvas.width = canvas.parentElement.clientWidth;
  const height = canvas.height = 200;
  const padding = 40;

  // Group by type
  const byType = {};
  history.forEach(h => {
    if (!byType[h.timeControl]) byType[h.timeControl] = [];
    byType[h.timeControl].push(h);
  });

  // Find min/max rating
  const allRatings = history.flatMap(h => {
    const isWhite = h.whiteId === state.user.id;
    const myRating = isWhite ? h.whiteRating : h.blackRating;
    return myRating || 1200;
  });
  const minRating = Math.min(...allRatings) - 50;
  const maxRating = Math.max(...allRatings) + 50;

  // Colors for each type
  const colors = {
    CLASSICAL: '#3b82f6',
    RAPID: '#10b981',
    BLITZ: '#f59e0b',
    BULLET: '#ef4444',
  };

  ctx.clearRect(0, 0, width, height);

  // Draw grid
  ctx.strokeStyle = '#374151';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = padding + (height - padding * 2) * i / 4;
    ctx.beginPath();
    ctx.moveTo(padding, y);
    ctx.lineTo(width - padding, y);
    ctx.stroke();
  }

  // Draw lines for each type
  Object.entries(byType).forEach(([type, games]) => {
    if (games.length < 2) return;

    ctx.strokeStyle = colors[type] || '#888';
    ctx.lineWidth = 2;
    ctx.beginPath();

    games.forEach((game, i) => {
      const isWhite = game.whiteId === state.user.id;
      const rating = isWhite ? game.whiteRating : game.blackRating;
      const x = padding + (width - padding * 2) * i / (games.length - 1);
      const y = padding + (height - padding * 2) * (1 - (rating - minRating) / (maxRating - minRating));

      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });

    ctx.stroke();
  });
}

// ========================================
// Theme Management
// ========================================

async function loadThemes() {
  try {
    const data = await api('/themes');
    state.themes = data;
    renderThemeSelectors();
    applyUserThemes();
  } catch (err) {
    console.error('Failed to load themes:', err);
  }
}

function renderThemeSelectors() {
  // Board themes
  const boardContainer = $('#board-themes');
  boardContainer.innerHTML = state.themes.boards.map(t => `
    <div class="theme-option theme-option-board" data-theme="${t.id}" title="${t.displayName}"></div>
  `).join('');

  // Piece themes
  const pieceContainer = $('#piece-themes');
  pieceContainer.innerHTML = state.themes.pieces.map(t => `
    <div class="theme-option theme-option-pieces" data-theme="${t.id}" title="${t.displayName}">${getPieceIcon(t.id)}</div>
  `).join('');

  // Settings themes
  const settingsContainer = $('#settings-themes');
  if (settingsContainer) {
    settingsContainer.innerHTML = `
      <div class="theme-category">
        <label>Tabuleiro</label>
        <div class="theme-options">${state.themes.boards.map(t => `
          <div class="theme-option theme-option-board" data-theme="${t.id}" title="${t.displayName}"></div>
        `).join('')}</div>
      </div>
      <div class="theme-category">
        <label>Peças</label>
        <div class="theme-options">${state.themes.pieces.map(t => `
          <div class="theme-option theme-option-pieces" data-theme="${t.id}" title="${t.displayName}">${getPieceIcon(t.id)}</div>
        `).join('')}</div>
      </div>
    `;
  }

  // Add click handlers
  $$('.theme-option[data-theme]').forEach(opt => {
    opt.onclick = () => selectTheme(opt.dataset.theme, opt.classList.contains('theme-option-board') ? 'board' : 'pieces');
  });
}

function getPieceIcon(theme) {
  const icons = {
    standard: '♔', alpha: '♚', merida: '♛', cburnett: '♜',
    fresca: '♝', reillycraig: '♞', tatiana: '♟', chessnut: '♖',
    spatial: '♕', pixel: '♙',
  };
  return icons[theme] || '♔';
}

function selectTheme(themeId, category) {
  // Update active state
  $$(`.theme-option[data-theme="${themeId}"]`).forEach(el => el.classList.add('active'));
  $$(`.theme-option:not([data-theme="${themeId}"])`).forEach(el => {
    if ((category === 'board' && el.classList.contains('theme-option-board')) ||
        (category === 'pieces' && el.classList.contains('theme-option-pieces'))) {
      el.classList.remove('active');
    }
  });

  // Update preferences
  if (category === 'board') {
    state.userPreferences.boardTheme = themeId;
    applyBoardTheme(themeId);
  } else {
    state.userPreferences.pieceTheme = themeId;
    applyPieceTheme(themeId);
  }

  // Save to server
  api('/auth/preferences', {
    method: 'PATCH',
    body: JSON.stringify(state.userPreferences),
  }).catch(err => console.error('Failed to save preferences:', err));
}

function applyUserThemes() {
  applyBoardTheme(state.userPreferences.boardTheme);
  applyPieceTheme(state.userPreferences.pieceTheme);
  applyBoardSize(state.userPreferences.boardSize);
}

function applyBoardTheme(themeId) {
  const theme = state.themes.boards.find(t => t.id === themeId);
  if (!theme) return;

  const root = document.documentElement;
  Object.entries(theme.cssVars).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

function applyPieceTheme(themeId) {
  const board = $('#chess-board');
  if (board) {
    board.dataset.pieceTheme = themeId;
    // Re-render pieces
    if (state.chess) {
      renderBoard();
    }
  }
}

function applyBoardSize(size) {
  state.userPreferences.boardSize = size;
  const board = $('#chess-board');
  if (board) {
    board.className = 'chess-board square-' + size;
  }
  $('#board-size')?.value = size;
  $('#board-size-value').textContent = size + 'px';
}

// ========================================
// Chess Board
// ========================================

function initChessBoard() {
  state.chess = new Chess();
  renderBoard();
  setupBoardEvents();
}

function renderBoard() {
  const board = $('#chess-board');
  if (!board || !state.chess) return;

  const pieceTheme = state.userPreferences.pieceTheme || 'standard';
  const pieceBaseUrl = `https://lichess1.org/assets/piece/${pieceTheme}/`;

  board.innerHTML = '';

  for (let rank = 7; rank >= 0; rank--) {
    for (let file = 0; file < 8; file++) {
      const square = document.createElement('div');
      const isLight = (rank + file) % 2 === 0;
      const squareName = String.fromCharCode(97 + file) + (rank + 1);

      square.className = `square ${isLight ? 'light' : 'dark'}`;
      square.dataset.square = squareName;

      // Coordinates
      if (file === 0) {
        const coord = document.createElement('span');
        coord.className = 'coordinates';
        coord.textContent = rank + 1;
        square.appendChild(coord);
      }
      if (rank === 0) {
        const coord = document.createElement('span');
        coord.className = 'coordinates';
        coord.textContent = String.fromCharCode(97 + file);
        square.appendChild(coord);
      }

      // Piece
      const piece = state.chess.get(squareName);
      if (piece) {
        const img = document.createElement('img');
        img.className = 'piece';
        img.draggable = false;
        const pieceCode = (piece.color === 'w' ? 'w' : 'b') + piece.type.toLowerCase();
        img.src = `${pieceBaseUrl}${pieceCode}.svg`;
        img.alt = pieceCode;
        square.appendChild(img);
      }

      board.appendChild(square);
    }
  }

  // Highlight last move
  highlightLastMove();

  // Highlight check
  highlightCheck();

  // Highlight legal moves for selected square
  highlightLegalMoves();
}

function setupBoardEvents() {
  const board = $('#chess-board');
  if (!board) return;

  // Click handling
  board.addEventListener('click', (e) => {
    const square = e.target.closest('.square');
    if (!square) return;
    handleSquareClick(square.dataset.square);
  });

  // Drag and drop
  board.addEventListener('dragstart', (e) => {
    const square = e.target.closest('.square');
    if (!square || !state.gameState?.isPlayer) return;

    const piece = state.chess.get(square.dataset.square);
    if (!piece) return;

    // Check if it's player's piece and turn
    const myColor = state.gameState.isWhite ? 'w' : 'b';
    if (piece.color !== myColor || state.chess.turn() !== myColor) return;

    square.classList.add('dragging');
    e.dataTransfer.setData('text/plain', square.dataset.square);
    e.dataTransfer.effectAllowed = 'move';
  });

  board.addEventListener('dragend', (e) => {
    const square = e.target.closest('.square');
    if (square) square.classList.remove('dragging');
    clearHighlights();
  });

  board.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  });

  board.addEventListener('drop', (e) => {
    e.preventDefault();
    const from = e.dataTransfer.getData('text/plain');
    const target = e.target.closest('.square');
    if (!target || !from) return;

    const to = target.dataset.square;
    if (from === to) return;

    makeMove(from, to);
  });

  // Keyboard navigation
  board.addEventListener('keydown', (e) => {
    if (!state.selectedSquare) return;

    let newSquare = null;
    const file = state.selectedSquare.charCodeAt(0);
    const rank = parseInt(state.selectedSquare[1]);

    switch (e.key) {
      case 'ArrowUp': newSquare = String.fromCharCode(file) + (rank + 1); break;
      case 'ArrowDown': newSquare = String.fromCharCode(file) + (rank - 1); break;
      case 'ArrowLeft': newSquare = String.fromCharCode(file - 1) + rank; break;
      case 'ArrowRight': newSquare = String.fromCharCode(file + 1) + rank; break;
      case 'Enter':
      case ' ':
        if (state.legalMoves.includes(state.selectedSquare)) {
          // This would need target square - simplified for now
        }
        break;
      case 'Escape':
        clearSelection();
        break;
    }

    if (newSquare && /^[a-h][1-8]$/.test(newSquare)) {
      selectSquare(newSquare);
      e.preventDefault();
    }
  });
}

function handleSquareClick(squareName) {
  if (!state.gameState?.isPlayer || state.gameState.status !== 'ACTIVE') return;

  const piece = state.chess.get(squareName);
  const myColor = state.gameState.isWhite ? 'w' : 'b';

  // If we have a selected square
  if (state.selectedSquare) {
    if (state.selectedSquare === squareName) {
      // Deselect
      clearSelection();
    } else if (piece && piece.color === myColor) {
      // Select different own piece
      selectSquare(squareName);
    } else if (state.legalMoves.includes(squareName)) {
      // Make move
      makeMove(state.selectedSquare, squareName);
    } else {
      // Invalid target
      clearSelection();
    }
  } else {
    // No selection yet
    if (piece && piece.color === myColor) {
      selectSquare(squareName);
    }
  }
}

function selectSquare(squareName) {
  state.selectedSquare = squareName;
  const moves = state.chess.moves({ square: squareName, verbose: true });
  state.legalMoves = moves.map(m => m.to);
  renderBoard();
}

function clearSelection() {
  state.selectedSquare = null;
  state.legalMoves = [];
  renderBoard();
}

function clearHighlights() {
  $$('.square.legal-move').forEach(s => s.classList.remove('legal-move'));
  $$('.square.premove').forEach(s => s.classList.remove('premove'));
}

function highlightLastMove() {
  if (!state.gameState?.moves) return;

  const moveList = state.gameState.moves.trim().split(' ');
  if (moveList.length === 0) return;

  const lastMove = moveList[moveList.length - 1];
  // Parse last move to get from/to squares (simplified)
  // This would need proper move parsing - using chess.js history instead
  const history = state.chess.history({ verbose: true });
  if (history.length > 0) {
    const last = history[history.length - 1];
    $(`.square[data-square="${last.from}"]`)?.classList.add('last-move');
    $(`.square[data-square="${last.to}"]`)?.classList.add('last-move');
  }
}

function highlightCheck() {
  if (state.chess.isCheck()) {
    const kingSquare = state.chess.turn() === 'w'
      ? state.chess.board().flat().find(p => p && p.type === 'k' && p.color === 'w')?.square
      : state.chess.board().flat().find(p => p && p.type === 'k' && p.color === 'b')?.square;
    if (kingSquare) {
      $(`.square[data-square="${kingSquare}"]`)?.classList.add('check');
    }
  }
}

function highlightLegalMoves() {
  state.legalMoves.forEach(target => {
    $(`.square[data-square="${target}"]`)?.classList.add('legal-move');
  });
}

// ========================================
// Game Logic
// ========================================

async function joinGame(gameId) {
  try {
    const data = await api(`/games/${gameId}`);
    handleGameState(data.game);
  } catch (err) {
    showToast('Erro ao entrar na partida: ' + err.message, 'error');
    navigate('lobby');
  }
}

function handleGameState(gameState) {
  state.gameState = gameState;
  state.currentGameId = gameState.id;

  // Initialize chess.js with FEN
  state.chess = new Chess(gameState.fen);

  // Set board orientation
  state.boardOrientation = gameState.isWhite ? 'white' : 'black';
  $('#chess-board').dataset.orientation = state.boardOrientation;

  // Update UI
  updateGameUI(gameState);
  renderBoard();
  renderMoveHistory();
  updateTimers();
  updateCapturedPieces();

  // Start timer updates
  startTimerUpdates();

  // Play game start sound
  if (gameState.status === 'ACTIVE' && gameState.moves === '') {
    playSound('gameStart');
  }
}

function updateGameUI(game) {
  // Player info
  $('#white-username').textContent = game.white.username;
  $('#white-rating').textContent = game.white.ratings?.find(r => r.type === game.timeControl)?.rating || 1200;
  $('#white-avatar').src = game.white.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${game.white.username}`;

  $('#black-username').textContent = game.black.username;
  $('#black-rating').textContent = game.black.ratings?.find(r => r.type === game.timeControl)?.rating || 1200;
  $('#black-avatar').src = game.black.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${game.black.username}`;

  // Turn indicator
  const turnEl = $('#turn-indicator');
  const isMyTurn = (game.turn === 'w' && game.isWhite) || (game.turn === 'b' && game.isBlack);
  turnEl.textContent = `${game.turn === 'w' ? '⬜' : '⬛'} Vez das ${game.turn === 'w' ? 'Brancas' : 'Pretas'}`;
  turnEl.classList.toggle('my-turn', isMyTurn);

  // Highlight active player
  $$('.player-info').forEach(el => el.classList.remove('active-turn'));
  if (game.turn === 'w') $('#white-username').closest('.player-info').classList.add('active-turn');
  else $('#black-username').closest('.player-info').classList.add('active-turn');

  // Game status
  if (game.status === 'FINISHED') {
    $('#resign-btn').disabled = true;
    $('#draw-btn').disabled = true;
    $('#abort-btn').disabled = true;
  }

  // Chat
  $('#chat-messages').innerHTML = '';
}

function updateTimers() {
  if (!state.gameState) return;

  $('#white-timer').textContent = formatTime(state.gameState.whiteTimeLeft);
  $('#black-timer').textContent = formatTime(state.gameState.blackTimeLeft);

  // Low time warning
  const whiteTimer = $('#white-timer');
  const blackTimer = $('#black-timer');
  whiteTimer.classList.toggle('low-time', state.gameState.whiteTimeLeft <= 10 && state.gameState.turn === 'w');
  blackTimer.classList.toggle('low-time', state.gameState.blackTimeLeft <= 10 && state.gameState.turn === 'b');

  // Play 10 second warning
  if (state.gameState.turn === 'w' && state.gameState.whiteTimeLeft === 10) playSound('tenSeconds');
  if (state.gameState.turn === 'b' && state.gameState.blackTimeLeft === 10) playSound('tenSeconds');
}

let timerInterval = null;

function startTimerUpdates() {
  if (timerInterval) clearInterval(timerInterval);

  timerInterval = setInterval(() => {
    if (!state.gameState || state.gameState.status !== 'ACTIVE') return;

    const now = Date.now();
    const lastMove = new Date(state.gameState.lastMoveAt).getTime();
    const elapsed = (now - lastMove) / 1000;

    if (state.gameState.turn === 'w') {
      state.gameState.whiteTimeLeft = Math.max(0, (state.gameState.whiteTimeLeft || state.gameState.initialTime) - elapsed);
    } else {
      state.gameState.blackTimeLeft = Math.max(0, (state.gameState.blackTimeLeft || state.gameState.initialTime) - elapsed);
    }

    updateTimers();

    // Check for timeout
    if (state.gameState.whiteTimeLeft <= 0 || state.gameState.blackTimeLeft <= 0) {
      clearInterval(timerInterval);
    }
  }, 1000);
}

function renderMoveHistory() {
  if (!state.gameState) return;

  const moves = state.gameState.moves.trim().split(' ').filter(m => m);
  const container = $('#moves-list');

  let html = '';
  for (let i = 0; i < moves.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const whiteMove = moves[i] || '';
    const blackMove = moves[i + 1] || '';

    html += `
      <div class="move-pair">
        <span class="move-number">${moveNum}.</span>
        <span class="move-white">${whiteMove}</span>
        <span class="move-black">${blackMove}</span>
      </div>
    `;
  }

  container.innerHTML = html;
  container.scrollTop = container.scrollHeight;
}

function updateCapturedPieces() {
  if (!state.chess) return;

  const captured = { w: [], b: [] };
  const history = state.chess.history({ verbose: true });

  history.forEach(move => {
    if (move.captured) {
      captured[move.color === 'w' ? 'b' : 'w'].push(move.captured);
    }
  });

  const pieceSymbols = { p: '♙', n: '♘', b: '♗', r: '♖', q: '♕' };

  $('#captured-white').innerHTML = captured.w.map(p => `
    <img class="captured-piece" src="https://lichess1.org/assets/piece/${state.userPreferences.pieceTheme}/b${p}.svg" alt="">
  `).join('');

  $('#captured-black').innerHTML = captured.b.map(p => `
    <img class="captured-piece" src="https://lichess1.org/assets/piece/${state.userPreferences.pieceTheme}/w${p}.svg" alt="">
  `).join('');
}

async function makeMove(from, to, promotion = 'q') {
  if (!state.gameState || state.gameState.status !== 'ACTIVE') return;

  const myColor = state.gameState.isWhite ? 'w' : 'b';
  if (state.chess.turn() !== myColor) {
    showToast('Não é sua vez', 'warning');
    return;
  }

  // Try move
  const move = state.chess.move({ from, to, promotion });
  if (!move) {
    showToast('Movimento inválido', 'error');
    return;
  }

  clearSelection();

  // Send via socket
  state.socket.emit('make_move', { move: from + to + (move.promotion || '') });

  // Play sound
  playSound(move.captured ? 'capture' : 'move');
  if (state.chess.isCheck()) playSound('check');
}

function handleMoveMade(data) {
  // Update local chess state
  state.chess.move(data.move);
  state.gameState.fen = data.fen;
  state.gameState.turn = data.turn;
  state.gameState.whiteTimeLeft = data.whiteTimeLeft;
  state.gameState.blackTimeLeft = data.blackTimeLeft;
  state.gameState.status = data.status;
  state.gameState.result = data.result;
  state.gameState.winnerId = data.winnerId;
  state.gameState.moves += ' ' + data.san;

  renderBoard();
  renderMoveHistory();
  updateTimers();
  updateCapturedPieces();
  updateGameUI(state.gameState);
}

function handleGameOver(gameState) {
  state.gameState = gameState;
  clearInterval(timerInterval);

  updateGameUI(gameState);
  renderBoard();

  // Show game over modal
  showGameOverModal(gameState);

  playSound('gameEnd');
}

function showGameOverModal(game) {
  const modal = $('#game-over-modal');
  const title = $('#game-over-title');
  const result = $('#game-result');
  const ratingChanges = $('#rating-changes');

  let resultHtml = '';
  let resultClass = '';

  if (game.result === 'WHITE_WINS') {
    resultClass = game.isWhite ? 'win' : 'loss';
    resultHtml = game.isWhite ? '🏆 Você venceu!' : '💀 Você perdeu!';
    title.textContent = 'Vitória das Brancas';
  } else if (game.result === 'BLACK_WINS') {
    resultClass = game.isBlack ? 'win' : 'loss';
    resultHtml = game.isBlack ? '🏆 Você venceu!' : '💀 Você perdeu!';
    title.textContent = 'Vitória das Pretas';
  } else {
    resultClass = 'draw';
    resultHtml = '⚖ Empate!';
    title.textContent = 'Empate';
  }

  result.innerHTML = `<div class="game-result-icon ${resultClass}">${resultClass === 'win' ? '🏆' : resultClass === 'loss' ? '💀' : '⚖'}</div><h3>${resultHtml}</h3>`;

  // Rating changes (would need to fetch updated ratings)
  ratingChanges.innerHTML = `
    <div class="rating-change">
      <span class="rating-change-label">Sua mudança</span>
      <span class="rating-change-value neutral">Calculando...</span>
    </div>
  `;

  show(modal);
}

function showDrawOfferModal(fromUserId) {
  const modal = $('#draw-offer-modal');
  const text = $('#draw-offer-text');
  text.textContent = 'Seu oponente ofereceu empate. Aceita?';
  show(modal);
  playSound('notify');
}

function showChallengeModal(challenge) {
  const modal = $('#challenge-modal');
  $('#chal-avatar').src = challenge.challenger.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${challenge.challenger.username}`;
  $('#chal-username').textContent = challenge.challenger.username;
  $('#chal-details').textContent = `${challenge.timeControl} • ${formatTime(challenge.initialTime)}+${challenge.increment} ${challenge.rated ? '• Ranqueada' : '• Casual'}`;

  // Store challenge ID for accept/decline
  modal.dataset.challengeId = challenge.id;

  show(modal);
  playSound('notify');
}

function hideModal(selector) {
  hide($(selector));
}

// ========================================
// Game Actions
// ========================================

async function offerDraw() {
  if (!state.currentGameId) return;
  state.socket.emit('offer_draw');
  showToast('Oferta de empate enviada', 'info');
}

async function acceptDraw() {
  if (!state.currentGameId) return;
  hideModal('#draw-offer-modal');
  state.socket.emit('accept_draw');
}

async function declineDraw() {
  hideModal('#draw-offer-modal');
}

async function resign() {
  if (!confirm('Tem certeza que deseja desistir?')) return;
  if (!state.currentGameId) return;

  state.socket.emit('resign');
}

async function abortGame() {
  if (!confirm('Tem certeza que deseja abortar a partida?')) return;
  if (!state.currentGameId) return;

  try {
    await api(`/games/${state.currentGameId}/abort`, { method: 'POST' });
    showToast('Partida abortada', 'info');
    navigate('lobby');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function acceptChallenge(challengeId) {
  hideModal('#challenge-modal');
  try {
    const data = await api(`/games/challenges/${challengeId}/accept`, { method: 'POST' });
    navigateToGame(data.game.id);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function declineChallenge(challengeId) {
  try {
    await api(`/games/challenges/${challengeId}/decline`, { method: 'POST' });
    showToast('Desafio recusado', 'info');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ========================================
// Matchmaking
// ========================================

let matchmakingStartTime = 0;
let matchmakingTimer = null;

function startMatchmaking(timeControl, initialTime, increment, rated) {
  state.matchmaking = true;
  matchmakingStartTime = Date.now();

  const modal = $('#matchmaking-modal');
  show(modal);

  matchmakingTimer = setInterval(() => {
    const elapsed = Math.floor((Date.now() - matchmakingStartTime) / 1000);
    $('#mm-time').textContent = `${elapsed}s`;
  }, 1000);

  state.socket.emit('matchmake', { timeControl, initialTime, increment, rated });
}

function cancelMatchmaking() {
  state.matchmaking = false;
  clearInterval(matchmakingTimer);
  hideModal('#matchmaking-modal');
  state.socket.emit('cancel_matchmake');
}

// ========================================
// Chat
// ========================================

function addChatMessage(data) {
  const container = $('#chat-messages');
  const isOwn = data.from === state.user.id;

  const msg = document.createElement('div');
  msg.className = `chat-message ${isOwn ? 'own' : ''}`;
  msg.innerHTML = `
    <div class="chat-message-header">
      <span class="chat-message-sender">${data.username}${isOwn ? ' (você)' : ''}</span>
      <span class="chat-message-time">${new Date(data.timestamp).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
    </div>
    <div class="chat-message-content">${escapeHtml(data.message)}</div>
  `;

  container.appendChild(msg);
  container.scrollTop = container.scrollHeight;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ========================================
// Leaderboard
// ========================================

async function loadLeaderboard() {
  const type = state.leaderboard.type;
  try {
    const data = await api(`/leaderboard/${type}?limit=50&offset=${state.leaderboard.page * 50}`);
    renderLeaderboard(data.leaderboard, type);
  } catch (err) {
    showToast('Erro ao carregar ranking', 'error');
  }
}

function renderLeaderboard(leaderboard, type) {
  const tbody = $('#leaderboard-body');
  tbody.innerHTML = leaderboard.map((entry, i) => `
    <tr>
      <td class="rank ${entry.rank <= 3 ? 'rank-' + entry.rank : ''}">${entry.rank}</td>
      <td class="player-cell">
        <img src="${entry.user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${entry.user.username}`}" alt="">
        ${entry.user.username}
      </td>
      <td class="rating">${entry.rating}</td>
      <td>${entry.gamesPlayed}</td>
    </tr>
  `).join('');

  // Update tabs
  $$('.lb-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.type === type);
  });
}

// ========================================
// Profile
// ========================================

async function loadProfile() {
  if (!state.user) return;

  $('#profile-avatar').src = state.user.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${state.user.username}`;
  $('#profile-username').textContent = state.user.username;
  $('#profile-joined').textContent = formatDate(state.user.createdAt);

  // Ratings
  if (state.user.ratings) {
    state.user.ratings.forEach(r => {
      $(`#prof-${r.type.toLowerCase()}`)?.textContent = r.rating;
    });
  }

  // Recent games
  try {
    const data = await api('/users/me/stats');
    renderRecentGames(data.ratingHistory);
    renderDetailedStats(data.stats);
  } catch (err) {
    console.error('Failed to load profile:', err);
  }
}

function renderRecentGames(history) {
  const container = $('#recent-games');
  if (!container) return;

  if (!history.length) {
    container.innerHTML = '<div class="empty-state">Nenhuma partida jogada ainda</div>';
    return;
  }

  container.innerHTML = history.slice(0, 10).map(game => {
    const isWhite = game.whiteId === state.user.id;
    const opponent = isWhite ? { username: game.blackUsername, avatar: game.blackAvatar } : { username: game.whiteUsername, avatar: game.whiteAvatar };
    let resultClass = 'draw', resultText = '½-½';

    if (game.result === 'WHITE_WINS') {
      resultClass = isWhite ? 'win' : 'loss';
      resultText = isWhite ? '1-0' : '0-1';
    } else if (game.result === 'BLACK_WINS') {
      resultClass = !isWhite ? 'win' : 'loss';
      resultText = !isWhite ? '1-0' : '0-1';
    }

    return `
      <div class="recent-game-item">
        <div class="recent-game-result">
          <div class="recent-game-opponent">
            <img src="${opponent.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${opponent.username}`}" alt="">
          </div>
          <div class="recent-game-result-icon ${resultClass}">${resultClass === 'win' ? '✓' : resultClass === 'loss' ? '✕' : '½'}</div>
        </div>
        <div class="recent-game-info">
          <div class="recent-game-time-control">${game.timeControl}</div>
          <div class="recent-game-date">${formatDateTime(game.endedAt)}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ========================================
// Settings
// ========================================

function loadSettings() {
  if (!state.user) return;

  $('#settings-username').value = state.user.username;
  $('#settings-email').value = state.user.email;
  $('#settings-avatar').value = state.user.avatar || '';

  // Notifications
  $('#notif-challenges').checked = true;
  $('#notif-moves').checked = true;
  $('#notif-chat').checked = true;
  $('#notif-sound').checked = state.soundEnabled;
}

// ========================================
// Event Listeners
// ========================================

function setupEventListeners() {
  // Auth tabs
  $$('.auth-tab').forEach(tab => {
    tab.onclick = () => {
      $$('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      const isLogin = tab.dataset.tab === 'login';
      toggle($('#login-form'), !isLogin);
      toggle($('#register-form'), isLogin);
      hide($('#auth-error'));
    };
  });

  // Login form
  $('#login-form').onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const email = formData.get('email');
    const password = formData.get('password');

    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuth(data.accessToken, data.user);
      hide($('#auth-container'));
      show($('#app'));
      connectSocket();
      loadThemes();
      loadUserStats();
      loadActiveGames();
    } catch (err) {
      show($('#auth-error')).textContent = err.message;
    }
  };

  // Register form
  $('#register-form').onsubmit = async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const email = formData.get('email');
    const username = formData.get('username');
    const password = formData.get('password');

    try {
      const data = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, username, password }),
      });
      setAuth(data.accessToken, data.user);
      hide($('#auth-container'));
      show($('#app'));
      connectSocket();
      loadThemes();
      loadUserStats();
      loadActiveGames();
    } catch (err) {
      show($('#auth-error')).textContent = err.message;
    }
  };

  // Logout
  $('#logout-btn').onclick = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch (e) {}
    clearAuth();
    disconnectSocket();
    show($('#auth-container'));
    hide($('#app'));
    navigate('lobby');
  };

  // Navigation
  $$('.nav-btn').forEach(btn => {
    btn.onclick = () => navigate(btn.dataset.view);
  });

  // User dropdown
  $('#user-avatar-btn').onclick = (e) => {
    e.stopPropagation();
    toggle($('#user-dropdown'));
  };
  document.onclick = () => hide($('#user-dropdown'));

  // Dropdown items
  $$('.dropdown-item[data-view]').forEach(item => {
    item.onclick = (e) => {
      e.preventDefault();
      hide($('#user-dropdown'));
      navigate(item.dataset.view);
    };
  });

  // Board size
  $('#board-size').oninput = (e) => applyBoardSize(parseInt(e.target.value));

  // Quick play time controls
  $$('.time-control-option').forEach(opt => {
    opt.onclick = () => {
      $$('.time-control-option').forEach(o => o.classList.remove('active'));
      opt.classList.add('active');
    };
  });

  // Quick play button
  $('#quick-play-btn').onclick = () => {
    const active = $('.time-control-option.active');
    if (!active) return;
    startMatchmaking(
      active.dataset.tc,
      parseInt(active.dataset.time),
      parseInt(active.dataset.inc),
      $('#quick-rated').checked
    );
  };

  // Custom challenge form
  $('#custom-challenge-form').onsubmit = async (e) => {
    e.preventDefault();
    const opponentId = $('#challenge-opponent').value;
    if (!opponentId) {
      showToast('Selecione um oponente', 'warning');
      return;
    }

    try {
      const data = await api('/games/challenge', {
        method: 'POST',
        body: JSON.stringify({
          challengedId: opponentId,
          timeControl: $('#challenge-tc').value.toUpperCase(),
          initialTime: parseInt($('#challenge-time').value),
          increment: parseInt($('#challenge-inc').value),
          rated: $('#challenge-rated').checked,
        }),
      });
      showToast('Desafio enviado!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  // Game actions
  $('#resign-btn').onclick = resign;
  $('#draw-btn').onclick = offerDraw;
  $('#abort-btn').onclick = abortGame;

  // Draw offer modal
  $('#accept-draw').onclick = acceptDraw;
  $('#decline-draw').onclick = declineDraw;

  // Challenge modal
  $('#accept-challenge').onclick = () => {
    const challengeId = $('#challenge-modal').dataset.challengeId;
    acceptChallenge(challengeId);
  };
  $('#decline-challenge').onclick = () => {
    const challengeId = $('#challenge-modal').dataset.challengeId;
    declineChallenge(challengeId);
  };

  // Game over modal
  $('#rematch-btn').onclick = () => {
    hideModal('#game-over-modal');
    // Could implement rematch logic here
    showToast('Funcionalidade de revanche em breve', 'info');
  };
  $('#back-to-lobby').onclick = () => {
    hideModal('#game-over-modal');
    navigate('lobby');
  };

  // Matchmaking modal
  $('#cancel-matchmaking').onclick = cancelMatchmaking;

  // Modal close buttons
  $$('.modal-close').forEach(btn => {
    btn.onclick = () => hide(btn.closest('.modal-overlay'));
  });
  $$('.modal-overlay').forEach(overlay => {
    overlay.onclick = (e) => {
      if (e.target === overlay) hide(overlay);
    };
  });

  // Chat
  $('#chat-form').onsubmit = (e) => {
    e.preventDefault();
    const input = $('#chat-input');
    const message = input.value.trim();
    if (!message || !state.currentGameId) return;

    state.socket.emit('chat_message', message);
    input.value = '';
  };

  // Leaderboard tabs
  $$('.lb-tab').forEach(tab => {
    tab.onclick = () => {
      state.leaderboard.type = tab.dataset.type;
      state.leaderboard.page = 0;
      loadLeaderboard();
    };
  });

  // Settings
  $('#save-avatar').onclick = async () => {
    const avatar = $('#settings-avatar').value.trim();
    try {
      await api('/users/me/avatar', {
        method: 'PATCH',
        body: JSON.stringify({ avatar }),
      });
      state.user.avatar = avatar;
      updateUserUI();
      showToast('Avatar atualizado', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  $('#notif-sound').onchange = (e) => {
    state.soundEnabled = e.target.checked;
  };

  // Refresh online users
  $('#refresh-online').onclick = loadOnlineUsers;
}

async function loadOnlineUsers() {
  try {
    const data = await api('/users/online/list');
    updateOnlineUsers(data.users);
  } catch (err) {
    console.error('Failed to load online users:', err);
  }
}

function selectOpponent(userId) {
  navigate('lobby');
  $('#challenge-opponent').value = userId;
  $('#challenge-opponent').focus();
}

// ========================================
// Initialization
// ========================================

async function init() {
  // Setup event listeners
  setupEventListeners();

  // Check authentication
  const authenticated = await initAuth();

  if (authenticated) {
    hide($('#auth-container'));
    show($('#app'));
    connectSocket();
    await loadThemes();
    loadUserStats();
    loadActiveGames();
    loadOnlineUsers();
  } else {
    show($('#auth-container'));
    hide($('#app'));
  }

  // Hide loading screen
  setTimeout(() => hide($('#loading-screen')), 500);
}

// Start app
init();

// Expose functions globally for inline handlers
window.acceptChallenge = acceptChallenge;
window.declineChallenge = declineChallenge;
window.navigateToGame = navigateToGame;