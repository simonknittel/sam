# Build context is the pnpm-monorepo directory:
#   docker build -f apps/relay/Dockerfile .
# The base images are Docker Hardened Images (see the requirements in
# docs/setup-local-machine.md). The runtime image has no shell and no package
# manager and runs as the user node.
FROM dhi.io/node:26.14.0-alpine3.23-dev@sha256:767fdb0e516d8ce3e69211acaceb5b8012667b468e77884d172c6b3241d871f4 AS build
RUN corepack enable
WORKDIR /monorepo

# The workspace packages of the relay service and their workspace
# dependencies (application uses wiki-editor)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/relay/package.json apps/relay/
COPY packages/application/package.json packages/application/
COPY packages/database/package.json packages/database/
COPY packages/domain/package.json packages/domain/
COPY packages/infrastructure/package.json packages/infrastructure/
COPY packages/wiki-editor/package.json packages/wiki-editor/
RUN pnpm install --frozen-lockfile --filter "@sam-monorepo/relay..." --ignore-scripts

COPY tsconfig.base.json ./
COPY packages/application packages/application
COPY packages/database packages/database
COPY packages/domain packages/domain
COPY packages/infrastructure packages/infrastructure
COPY packages/wiki-editor packages/wiki-editor
COPY apps/relay apps/relay
# The build of packages/database generates the Prisma client
RUN pnpm --filter "@sam-monorepo/relay..." run build
# See apps/collab/Dockerfile for the reason of --ignore-scripts
RUN pnpm --filter "@sam-monorepo/relay" deploy --prod --ignore-scripts /deploy

FROM dhi.io/node:26.14.0-alpine3.23@sha256:d4b4f027e4dee26945c063042686fe57c522340a1fa5f08f9ab7453954ac22f5
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /deploy ./

EXPOSE 5220
CMD ["node", "dist/index.js"]
