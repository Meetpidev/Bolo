FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json bun.lock ./
COPY tsconfig.json vite.config.ts server.ts ./
COPY index.html ./
COPY public ./public
COPY frontend ./frontend
COPY backend ./backend

RUN npm ci
RUN ./node_modules/.bin/prisma generate --schema=backend/prisma/schema.prisma
RUN npm run build

FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production
ENV PORT=3000

WORKDIR /app

COPY package.json package-lock.json bun.lock ./
COPY tsconfig.json server.ts ./
COPY backend ./backend
COPY frontend/package.json ./frontend/package.json
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY docker-entrypoint.sh ./docker-entrypoint.sh

RUN sed -i 's/\r$//' ./docker-entrypoint.sh && chmod +x ./docker-entrypoint.sh

EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
CMD ["./node_modules/.bin/tsx", "server.ts"]
