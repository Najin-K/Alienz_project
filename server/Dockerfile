# Alienz server image.
# Build context is the repo root (see docker-compose.yml) so that shared/,
# which the server imports, is available.

FROM node:22-alpine

ENV NODE_ENV=production

WORKDIR /app
COPY shared ./shared

WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server/src ./src

USER node
CMD ["node", "src/index.js"]
