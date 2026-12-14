FROM oven/bun:1 AS build

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
ENV NODE_ENV=development
ENV DATABASE_URL=postgresql://postgres:postgres@localhost:5432/hello_poetry_dev?schema=public
ARG PRISMA_SCHEMA=src/generic-subdomains/persistance/prisma/schema.prisma
RUN bunx prisma generate --schema $PRISMA_SCHEMA
ENV NODE_ENV=production
RUN bun run build

FROM oven/bun:1 AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

COPY --from=build /app/dist ./dist
COPY --from=build /app/prisma.config.ts ./prisma.config.ts
COPY --from=build /app/src/server-config/utils/loadEnv.ts ./src/server-config/utils/loadEnv.ts
COPY --from=build /app/src/server-config/utils/databaseSafety.ts ./src/server-config/utils/databaseSafety.ts
COPY --from=build /app/src/generic-subdomains/persistance/prisma ./src/generic-subdomains/persistance/prisma

EXPOSE 5000

CMD ["sh", "-c", "if [ -z \"$DATABASE_URL\" ]; then echo 'DATABASE_URL AUSENTE'; exit 1; fi; echo 'DATABASE_URL DEFINIDA'; bunx prisma migrate deploy --schema src/generic-subdomains/persistance/prisma/schema.prisma && exec bun dist/Server.js"]
