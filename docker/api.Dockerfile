# API + worker image (same build, different command)
FROM node:22-alpine AS base
RUN npm i -g pnpm@10.34.9
WORKDIR /repo

FROM base AS build
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/tsconfig/package.json packages/tsconfig/
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --filter @edu/api... --ignore-scripts
COPY packages/tsconfig packages/tsconfig
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @edu/shared build \
 && pnpm --filter @edu/api exec prisma generate \
 && pnpm --filter @edu/api build \
 && pnpm rebuild argon2 \
 && pnpm deploy --filter @edu/api --prod --legacy /out \
 && cp -r apps/api/dist apps/api/prisma /out/ \
 && cd /out && ./node_modules/.bin/prisma generate --schema prisma/schema.prisma

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
