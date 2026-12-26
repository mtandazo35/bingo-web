# Interfaz del sistema: se compila con Node y se sirve con nginx (que además
# reenvía /api a la API de Go, así navegador, interfaz y API comparten origen).
FROM node:24-alpine AS compilar
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --chmod=755 proxy-confiable.sh /docker-entrypoint.d/40-proxy-confiable.sh
COPY --from=compilar /src/dist /usr/share/nginx/html
EXPOSE 80
