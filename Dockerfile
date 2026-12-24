# Production image: one Node process serves the built client and the Socket.IO game server.
# Node 26.14.0 matches .nvmrc; .npmrc sets engine-strict, so the bundled npm must be 11.x.

# Stage 1: install all dependencies and build shared, server and client.
FROM node:26.14.0-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: production dependencies and built output only.
FROM node:26.14.0-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/shared/dist shared/dist
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/client/dist client/dist
# The server resolves client/dist and data/scores.json relative to server/dist.
RUN mkdir -p server/data && chown node:node server/data
USER node
EXPOSE 3004
CMD ["node", "server/dist/main.js"]
