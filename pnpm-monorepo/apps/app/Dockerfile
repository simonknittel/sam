# Build context is the pnpm-monorepo directory:
#   docker build -f apps/app/Dockerfile .
# The base images are Docker Hardened Images (see the requirements in
# docs/development/setup-local-machine.md). The runtime image has no shell and no package
# manager and runs as the user node.
#
# The image contains no setting of an environment: the server reads them when
# it starts (see src/env.ts).
FROM dhi.io/node:26.15.1-alpine3.23-dev@sha256:3b3b06d51f73a931a02c37d678034a7508fe79b3fb2a49d8d817277e032cfd51 AS base
WORKDIR /monorepo

# Node.js does not contain Corepack. Thus npm installs the pnpm version of the
# packageManager field.
COPY package.json ./
RUN PNPM_VERSION="$(node --print "require('./package.json').packageManager.split('@')[1]")" \
  && npm install --global "pnpm@$PNPM_VERSION"

COPY pnpm-lock.yaml pnpm-workspace.yaml ./
# The workspace packages of the app and their workspace dependencies
COPY apps/app/package.json apps/app/
COPY packages/api-contract/package.json packages/api-contract/
COPY packages/application/package.json packages/application/
COPY packages/changelog/package.json packages/changelog/
COPY packages/database/package.json packages/database/
COPY packages/domain/package.json packages/domain/
COPY packages/infrastructure/package.json packages/infrastructure/
COPY packages/mcp/package.json packages/mcp/
COPY packages/remote-control-program-runtime/package.json packages/remote-control-program-runtime/
COPY packages/wiki-editor/package.json packages/wiki-editor/
# See apps/collab/Dockerfile for the reason of --ignore-scripts
ENV PNPM_INSTALL_OPTIONS="--frozen-lockfile --filter @sam-monorepo/app... --ignore-scripts"

FROM base AS build
RUN pnpm install $PNPM_INSTALL_OPTIONS

COPY tsconfig.base.json ./
COPY packages/api-contract packages/api-contract
COPY packages/application packages/application
COPY packages/changelog packages/changelog
COPY packages/database packages/database
COPY packages/domain packages/domain
COPY packages/infrastructure packages/infrastructure
COPY packages/mcp packages/mcp
COPY packages/remote-control-program-runtime packages/remote-control-program-runtime
COPY packages/wiki-editor packages/wiki-editor
COPY apps/app apps/app
# The IDs of the server actions depend on the key. A key that does not change
# keeps the IDs, thus the open tabs keep working after a release. Without the
# secret, Next.js makes a random key for each build. The build writes the key
# into .next, thus it is not a secret in the image.
RUN --mount=type=secret,id=server_actions_encryption_key,env=NEXT_SERVER_ACTIONS_ENCRYPTION_KEY \
  NEXT_TELEMETRY_DISABLED=1 SKIP_VALIDATION=1 pnpm --filter "@sam-monorepo/app" run build \
  && rm -rf apps/app/.next/cache apps/app/node_modules packages/*/node_modules

# A new installation without the development dependencies. `pnpm deploy`
# would change the layout of node_modules, but the build output links to the
# packages in the node_modules of the monorepo root. The same lockfile gives
# the same paths.
FROM base AS production
COPY --from=build /monorepo/packages packages
COPY --from=build /monorepo/apps/app apps/app
RUN pnpm install $PNPM_INSTALL_OPTIONS --prod \
  && mkdir /next-cache

FROM dhi.io/node:26.15.1-alpine3.23@sha256:dc8d37d3f29c0fde8df18d01d2301d9d9af15bc67b37a19efdbd3260286d109d
WORKDIR /monorepo/apps/app
COPY --from=production /monorepo /monorepo
# The only directory that the server writes to: the image optimization and
# unstable_cache() write into it. A new volume on it takes the owner of the
# directory in the image.
# --chown changes only the directories that the COPY creates.
COPY --from=production --chown=node:node /next-cache .next/cache
ARG RELEASE_NUMBER
ARG COMMIT_SHA
ENV NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  RELEASE_NUMBER=$RELEASE_NUMBER \
  COMMIT_SHA=$COMMIT_SHA

EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start"]
