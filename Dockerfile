# syntax=docker/dockerfile:1
FROM node:22.12.0-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22.12.0-alpine AS backend
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22.12.0-alpine
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=backend --chown=node:node /app/backend/node_modules ./node_modules
COPY --from=backend --chown=node:node /app/backend/dist ./dist
COPY --from=backend --chown=node:node /app/backend/package.json ./package.json
COPY --from=frontend --chown=node:node /app/frontend/dist ./public
USER node
EXPOSE 3000
CMD ["node", "--max-old-space-size=192", "dist/index.js"]
