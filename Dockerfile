FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=oven/bun:1.3.14 /usr/local/bin/bun /usr/local/bin/bun

FROM base AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ARG APP_BUILD_DATE
RUN APP_BUILD_DATE="$APP_BUILD_DATE" bun run build

FROM base AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN groupadd --system --gid 1001 nextjs && useradd --system --uid 1001 --gid nextjs nextjs
COPY --from=build --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nextjs /app/.next/static ./.next/static
COPY --from=build --chown=nextjs:nextjs /app/public ./public
COPY --from=build --chown=nextjs:nextjs /app/build-info.json ./build-info.json
# App and worker run migrations from this same image before serving/processing.
COPY --from=build --chown=nextjs:nextjs /app/node_modules ./node_modules
COPY --from=build --chown=nextjs:nextjs /app/prisma ./prisma
COPY --from=build --chown=nextjs:nextjs /app/prisma.config.ts ./prisma.config.ts
COPY --from=build --chown=nextjs:nextjs /app/scripts ./scripts
COPY --from=build --chown=nextjs:nextjs /app/src/lib/transfers.ts ./src/lib/transfers.ts
COPY --from=build --chown=nextjs:nextjs /app/src/lib/storage-io.ts ./src/lib/storage-io.ts
COPY --from=build --chown=nextjs:nextjs /app/src/lib/errors.ts ./src/lib/errors.ts
COPY --from=build --chown=nextjs:nextjs /app/src/generated ./src/generated
USER nextjs
EXPOSE 3000
CMD ["bun", "scripts/container-start.ts", "app"]
