# Chess Arena
Projeto multiplayer em tempo real, Node.js + Socket.IO + chess.js. Não usa IA nem API paga.

## Executar sem PowerShell
Publique esta pasta em um serviço que suporte Node.js e WebSockets (por exemplo Render). Envie os arquivos a um repositório GitHub pelo navegador, crie um Web Service, use `npm install` como build e `npm start` como start. O serviço fornece uma URL pública. Planos gratuitos podem suspender o servidor e apagar arquivos locais. Para testar no PC com Node instalado, execute `npm install` e `npm start` no Prompt de Comando, depois abra http://localhost:3000.

## Uso
Abra em dois navegadores/perfis diferentes, escolha apelidos e crie uma sala. Compartilhe o código e entre pelo segundo navegador. Elo inicial 1200, K=32, ranking por pontuação. Seis temas, três estilos de peças, relógio, histórico, roque, promoção, en passant e validação de movimentos no servidor. Desconexão conta como derrota. Identidade de visitante por token local; não é login com senha. Dados de Elo em ratings.json; configure armazenamento persistente para publicação. Não há bots, autenticação completa, reconexão de partidas, proteção antitrapaça ou banco de dados externo nesta versão. Não foi testado em navegador nem publicado. Não exponha como serviço competitivo de produção sem melhorias de segurança, persistência e moderação.
