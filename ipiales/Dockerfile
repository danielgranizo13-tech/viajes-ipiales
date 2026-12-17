FROM node:24-bookworm-slim
WORKDIR /app
COPY ipiales/package.json ipiales/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY ipiales/server.cjs ipiales/session.cjs ipiales/availability.cjs ipiales/trips.cjs ./
COPY ipiales/site ./site
ENV NODE_ENV=production
CMD ["node","server.cjs"]
