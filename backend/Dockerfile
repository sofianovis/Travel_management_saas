# syntax=docker/dockerfile:1
# The API. The same image also applies the database migrations (see
# infrastructure/compose.yml), so the two can never be different versions.

FROM node:24-alpine AS base
WORKDIR /app
# Prisma's migration engine is linked against OpenSSL.
RUN apk add --no-cache openssl

FROM base AS build
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

FROM base AS production-modules
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY prisma ./prisma
COPY prisma7.config.ts ./
RUN npx prisma generate

FROM base
ENV NODE_ENV=production \
    FILES_DIR=/data/files \
    DOTENV_CONFIG_QUIET=true
COPY --from=production-modules /app ./
COPY --from=build /app/dist ./dist
# The passport reader's model: read from disk, never downloaded.
COPY assets ./assets
# Uploaded files: a volume mounted here starts with this owner.
RUN mkdir -p /data/files && chown -R node:node /data/files
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=4 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/health/ready').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
