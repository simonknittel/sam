# Build context is the pnpm-monorepo directory:
#   docker build -f apps/auth/Dockerfile .
# The base images are Docker Hardened Images (see the requirements in
# docs/development/setup-local-machine.md). The runtime image has no shell and no package
# manager and runs as the user node.
FROM dhi.io/node:26.15.1-alpine3.23-dev@sha256:3b3b06d51f73a931a02c37d678034a7508fe79b3fb2a49d8d817277e032cfd51 AS build
WORKDIR /monorepo

# Node.js does not contain Corepack. Thus npm installs the pnpm version of the
# packageManager field.
COPY package.json ./
RUN PNPM_VERSION="$(node --print "require('./package.json').packageManager.split('@')[1]")" \
  && npm install --global "pnpm@$PNPM_VERSION"

COPY pnpm-lock.yaml pnpm-workspace.yaml ./
# The workspace packages of the login service and their workspace
# dependencies (application uses wiki-editor)
COPY apps/auth/package.json apps/auth/
COPY packages/api-contract/package.json packages/api-contract/
COPY packages/application/package.json packages/application/
COPY packages/changelog/package.json packages/changelog/
COPY packages/database/package.json packages/database/
COPY packages/domain/package.json packages/domain/
COPY packages/infrastructure/package.json packages/infrastructure/
COPY packages/mcp/package.json packages/mcp/
COPY packages/wiki-editor/package.json packages/wiki-editor/
RUN pnpm install --frozen-lockfile --filter "@sam-monorepo/auth..." --ignore-scripts

COPY tsconfig.base.json ./
COPY packages/api-contract packages/api-contract
COPY packages/application packages/application
COPY packages/changelog packages/changelog
COPY packages/database packages/database
COPY packages/domain packages/domain
COPY packages/infrastructure packages/infrastructure
COPY packages/mcp packages/mcp
COPY packages/wiki-editor packages/wiki-editor
COPY apps/auth apps/auth
# The build of packages/database generates the Prisma client
RUN pnpm --filter "@sam-monorepo/auth..." run build
# See apps/collab/Dockerfile for the reason of --ignore-scripts
RUN pnpm --filter "@sam-monorepo/auth" deploy --prod --ignore-scripts /deploy

FROM dhi.io/node:26.15.1-alpine3.23@sha256:dc8d37d3f29c0fde8df18d01d2301d9d9af15bc67b37a19efdbd3260286d109d
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /deploy ./

EXPOSE 5240
# The limit of the heap follows the memory limit of the container, like in the
# relay service
CMD ["node", "--max-old-space-size-percentage=60", "dist/index.js"]
