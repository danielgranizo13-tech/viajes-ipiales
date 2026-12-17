FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/package.json
COPY shared/package.json ./shared/package.json
RUN npm ci
COPY frontend ./frontend
COPY shared ./shared
ARG VITE_API_URL=https://viajes-ipiales-production.up.railway.app/api
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build -w shared && npm run build -w frontend

FROM nginx:alpine
COPY --from=build /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
