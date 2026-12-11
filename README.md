# Chess Pro

Jogo de xadrez com modo local para dois jogadores e robô básico de jogadas legais aleatórias, relógio, histórico, temas e chat local. Não inclui multiplayer remoto, contas, Elo real ou Stockfish.

## Executar no PC
Instale Node.js 22. Na pasta do projeto:
```sh
npm install
npm run dev
```

## GitHub e Render
Extraia o ZIP e envie o conteúdo da pasta (incluindo Dockerfile) para a raiz do repositório.
No Render, use Web Service, runtime Docker, branch main, Dockerfile Path `./Dockerfile`, Root Directory vazio e Docker Command vazio. Faça Manual Deploy > Deploy latest commit.

Alternativa: Static Site, Build Command `npm install && npm run build`, Publish Directory `dist`.

## Produção local
```sh
npm install
npm run build
npm start
```

O servidor usa PORT ou 3000. O projeto não requer segredos.
