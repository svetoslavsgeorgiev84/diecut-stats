# syntax=docker/dockerfile:1

FROM node:22-alpine AS frontend-build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS api
ENV NODE_ENV=production
WORKDIR /app
RUN apk add --no-cache ca-certificates
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY db ./db
COPY server/src ./server/src
COPY shared ./shared
COPY scripts/import-production.ts scripts/legacyArchive.ts ./scripts/
COPY src/utils/csvParser.ts ./src/utils/csvParser.ts
COPY docker/api-entrypoint.sh /usr/local/bin/api-entrypoint
RUN chmod 0755 /usr/local/bin/api-entrypoint
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/api-entrypoint"]

FROM nginx:alpine AS web
COPY --from=frontend-build /app/dist /usr/share/nginx/html
COPY web/nginx.conf.template /etc/nginx/templates/default.conf.template
EXPOSE 80
