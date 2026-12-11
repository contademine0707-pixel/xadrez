FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=10000
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev; fi \
    && npm cache clean --force
COPY --chown=node:node server.js bot.js ./
COPY --chown=node:node public ./public
RUN mkdir -p /app/data && chown node:node /app/data
ENV RATINGS_FILE=/app/data/ratings.json
USER node
EXPOSE 10000
CMD ["node", "server.js"]
