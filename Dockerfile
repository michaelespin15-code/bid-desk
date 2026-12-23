FROM node:22-alpine AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/agent/package.json packages/agent/
COPY packages/api/package.json packages/api/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY packages/web/package.json packages/web/

FROM manifests AS page
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY packages/shared packages/shared
COPY packages/web packages/web
RUN npm run build -w @bid-desk/web

# the server runs the TypeScript files as they are: Node 22 strips the types
FROM manifests
ENV NODE_ENV=production
RUN npm ci --no-audit --no-fund --omit=dev -w @bid-desk/api -w @bid-desk/agent -w @bid-desk/db -w @bid-desk/shared \
    && npm cache clean --force
COPY packages/agent/src packages/agent/src
COPY packages/api/src packages/api/src
COPY packages/api/fixtures packages/api/fixtures
COPY packages/db/src packages/db/src
COPY packages/db/migrations packages/db/migrations
COPY packages/shared/src packages/shared/src
COPY eval/key/notices.json eval/key/notices.json
COPY --from=page /app/packages/web/dist packages/web/dist
# the worker's spend ledger lives here, on a volume
RUN mkdir /data && chown node:node /data
USER node
CMD ["node", "packages/api/src/main.ts"]
