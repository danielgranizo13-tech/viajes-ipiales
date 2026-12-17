FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY shared/package.json ./shared/package.json
RUN npm ci
COPY backend ./backend
COPY shared ./shared
RUN npm run build -w shared && npm run db:generate -w backend && npm run build -w backend

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001 APP_DATA_DIR=/app/backend/data
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /app/backend/data && chown node:node /app/backend/data
USER node
EXPOSE 3001
CMD ["sh", "-c", "npm run db:migrate -w backend && npm run start -w backend"]
