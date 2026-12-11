# Chess Arena
Multiplayer em tempo real com Node.js, Express, Socket.IO e chess.js.

## Local
Com Node.js 22: `npm install` e `npm start`. Abra http://localhost:3000.
O primeiro npm install gera package-lock.json; envie-o ao GitHub para builds reproduzíveis.

## Docker
```sh
docker build -t chess-arena .
docker run --rm -p 10000:10000 chess-arena
```
Abra http://localhost:10000. Verifique também /healthz.

## Render
Crie um Web Service, conecte o repositório GitHub, escolha Docker como runtime e a branch main. Deixe Root Directory vazio se Dockerfile estiver na raiz; Dockerfile Path: ./Dockerfile. Não configure comandos de build/start Node separados. Health Check Path: /healthz. O servidor usa PORT do Render e escuta em 0.0.0.0. Use uma única instância, pois salas e partidas ficam na memória.

O arquivo de ranking fica em /app/data/ratings.json no Docker. Sem disco persistente, poderá desaparecer em reinícios/deploys. Para persistência, em plano compatível, monte um disco em /app/data e confirme que o usuário node (UID 1000) pode escrever nele. RATINGS_FILE permite escolher outro caminho gravável. Partidas em andamento não sobrevivem a reinícios.

## Uso e teste manual
Abra dois perfis de navegador diferentes, escolha apelidos, crie uma sala e entre pelo código. Teste e2-e4, e7-e5, jogada ilegal, relógio, desistência, ranking, busca de adversário e temas. Elo inicial 1200, K=32. Desconexão conta como derrota. Identidade de visitante por token local; não é login com senha. Não há bots, autenticação completa, reconexão de partidas, proteção antitrapaça ou banco externo. Não exponha como serviço competitivo de produção sem melhorias de segurança, persistência e moderação.

## Validação desta entrega
Sintaxe JavaScript verificada. Instalação de dependências bloqueada por DNS do ambiente; Docker indisponível. Build, execução e teste multiplayer ainda precisam ser realizados em ambiente com acesso ao npm e Docker.
