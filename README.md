# ♟ Chess Online

Plataforma completa de xadrez online com sistema de rating ELO, múltiplos temas de tabuleiro/peças, partidas em tempo real via WebSocket, e pronto para deploy no Render.

## ✨ Funcionalidades

- **Autenticação completa**: Registro, login, JWT, refresh tokens, sessões seguras
- **Sistema ELO/Glicko-2**: Ratings separados por controle de tempo (Clássica, Rápida, Blitz, Bullet)
- **Partidas em tempo real**: WebSocket (Socket.io) para movimentos instantâneos, chat, ofertas de empate
- **Múltiplos temas**: 8 temas de tabuleiro + 10 temas de peças (carregados do CDN do Lichess)
- **Lobby completo**: Jogadores online, desafios, partidas rápidas, desafios personalizados
- **Leaderboard**: Rankings globais e por categoria
- **Perfil detalhado**: Histórico de rating, estatísticas, partidas recentes
- **Responsivo**: Funciona em desktop e mobile

## 🛠 Stack Tecnológica

| Camada | Tecnologia |
|--------|------------|
| Backend | Node.js 20 + Express |
| Real-time | Socket.io |
| Database | PostgreSQL + Prisma ORM |
| Auth | JWT + bcryptjs |
| Frontend | Vanilla JS (ES Modules) + CSS Variables |
| Chess Logic | chess.js |
| Deploy | Docker + Render |

## 🚀 Início Rápido

### Pré-requisitos
- Node.js 20+
- PostgreSQL 16+ (ou Docker)
- npm/yarn/pnpm

### 1. Clone e instale

```bash
git clone <seu-repo>
cd chess-online
npm install
```

### 2. Configure o ambiente

```bash
cp .env.example .env
# Edite .env com suas configurações
```

### 3. Inicie o banco (Docker)

```bash
docker-compose up -d postgres
```

### 4. Configure o banco

```bash
npm run prisma:generate
npm run prisma:migrate
npm run db:seed  # Opcional: cria usuários demo
```

### 5. Inicie o servidor

```bash
npm run dev
```

Acesse: http://localhost:3000

## 🐳 Docker (Produção)

```bash
# Build
docker build -t chess-online .

# Run
docker run -p 3000:3000 \
  -e DATABASE_URL="postgresql://..." \
  -e JWT_SECRET="sua-chave-secreta" \
  -e FRONTEND_URL="https://seu-dominio.com" \
  chess-online
```

## ☁️ Deploy no Render

### Opção 1: Blueprint (Recomendado)

1. Faça push para GitHub
2. No Render Dashboard: **New > Blueprint**
3. Conecte seu repositório
4. O `render.yaml` criará automaticamente:
   - PostgreSQL (starter plan)
   - Web Service (Node.js)

### Opção 2: Manual

1. Crie um **PostgreSQL** no Render
2. Crie um **Web Service**:
   - Build Command: `npm ci && npx prisma generate && npx prisma migrate deploy`
   - Start Command: `node src/server.js`
   - Environment Variables:
     - `DATABASE_URL` (do PostgreSQL)
     - `JWT_SECRET` (generateValue: true)
     - `FRONTEND_URL` (sua URL do Render)
     - `NODE_ENV=production`

## 📁 Estrutura do Projeto

```
chess-online/
├── prisma/
│   ├── schema.prisma      # Schema do banco
│   └── seed.js            # Seed com dados demo
├── src/
│   ├── config/            # Configurações
│   ├── middleware/        # Auth, error handling
│   ├── routes/            # API routes
│   │   ├── auth.js        # Login, register, me
│   │   ├── games.js       # Partidas, desafios
│   │   ├── users.js       # Perfil, stats
│   │   ├── themes.js      # Temas
│   │   └── leaderboard.js # Rankings
│   ├── services/          # Lógica de negócio
│   │   ├── game.js        # Gerenciamento de partidas
│   │   └── rating.js      # ELO/Glicko-2
│   ├── socket/            # Socket.io handlers
│   └── server.js          # Entry point
├── public/
│   ├── css/main.css       # Estilos completos
│   ├── js/main.js         # App frontend
│   └── index.html         # SPA entry
├── Dockerfile
├── docker-compose.yml
├── render.yaml
└── package.json
```

## 🎮 Como Jogar

1. **Registre-se** com email, username e senha
2. No **Lobby**, veja jogadores online
3. **Partida Rápida**: Clique em um controle de tempo (Bullet, Blitz, Rápida, Clássica) e "Buscar Partida"
4. **Desafio Personalizado**: Selecione oponente, tempo, incremento e clique "Desafiar"
5. **Durante a partida**:
   - Clique/arraste peças para mover
   - Chat lateral para conversar
   - Botões: Desistir, Oferecer Empate, Abortar
6. **Ranking**: Veja o leaderboard por categoria
7. **Perfil**: Suas estatísticas e histórico de rating

## ⌨️ Atalhos do Tabuleiro

| Tecla | Ação |
|-------|------|
| Setas | Navegar entre casas |
| Enter/Espaço | Selecionar/mover |
| Escape | Cancelar seleção |

## 🎨 Temas Disponíveis

### Tabuleiros (8)
- Clássico Madeira, Verde Tournament, Azul Moderno, Marrom Quente
- Cinza Neutro, Modo Escuro, Roxo Elegante, Azul Oceano

### Peças (10 - via CDN Lichess)
- Standard, Alpha, Mérida, Cburnett, Fresca
- ReillyCraig, Tatiana, Chessnut, Spatial 3D, Pixel Art

## 🔧 Scripts Disponíveis

```bash
npm run dev           # Desenvolvimento com hot reload
npm run start         # Produção
npm run prisma:generate  # Gerar Prisma Client
npm run prisma:migrate   # Rodar migrações
npm run prisma:studio    # Abrir Prisma Studio
npm run prisma:deploy    # Deploy migrações (produção)
npm run db:seed          # Popular banco com dados demo
```

## 📊 Modelo de Dados

Principais modelos:
- **User**: id, email, username, passwordHash, avatar, themes, isOnline
- **Rating**: userId, type (CLASSICAL/RAPID/BLITZ/BULLET), rating, rd, vol, gamesPlayed
- **Game**: whiteId, blackId, timeControl, fen, pgn, moves, status, result, timers
- **Challenge**: challengerId, challengedId, timeControl, rated, status
- **Theme**: name, category (BOARD/PIECES), cssVars
- **UserSession**: userId, token, expiresAt

## 🔒 Segurança

- Helmet.js para headers de segurança
- Rate limiting (geral e auth)
- Bcrypt para hash de senhas (12 rounds)
- JWT com expiração curta + refresh tokens
- Cookies HttpOnly + Secure + SameSite
- Validação de entrada em todas as rotas
- Prepared statements via Prisma (prevenção SQL injection)

## 🧪 Testes

```bash
# TODO: Adicionar testes
# npm test
```

## 📝 Licença

MIT License - sinta-se livre para usar e modificar.

## 🤝 Contribuindo

1. Fork o projeto
2. Crie uma branch (`git checkout -b feature/nova-funcionalidade`)
3. Commit suas mudanças (`git commit -m 'Adiciona nova funcionalidade'`)
4. Push para a branch (`git push origin feature/nova-funcionalidade`)
5. Abra um Pull Request

## 🐛 Issues Conhecidos / TODO

- [ ] Testes automatizados (Jest + Supertest)
- [ ] Matchmaking automático melhorado
- [ ] Revanche automática
- [ ] Análise de partida (engine)
- [ ] Torneios
- [ ] Notificações push
- [ ] App mobile (PWA)
- [ ] Internacionalização (i18n)

---

**Desenvolvido com ♟ para a comunidade de xadrez**