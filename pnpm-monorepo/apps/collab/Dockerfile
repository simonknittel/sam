# Build context is the pnpm-monorepo directory:
#   docker build -f apps/collab/Dockerfile .
# The base images are Docker Hardened Images (see the requirements in
# docs/setup-local-machine.md). The runtime image has no shell and no package
# manager and runs as the user node.
FROM dhi.io/node:26.15.0-alpine3.23-dev@sha256:ff59f09b46c70be3c97cb8a269fee11ad0eccbad67b9d8a57f28875146fe86ac AS build
WORKDIR /monorepo

# Node.js does not contain Corepack. Thus npm installs the pnpm version of the
# packageManager field.
COPY package.json ./
RUN PNPM_VERSION="$(node --print "require('./package.json').packageManager.split('@')[1]")" \
  && npm install --global "pnpm@$PNPM_VERSION"

COPY pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/collab/package.json apps/collab/
COPY packages/database/package.json packages/database/
COPY packages/domain/package.json packages/domain/
COPY packages/wiki-editor/package.json packages/wiki-editor/
RUN pnpm install --frozen-lockfile --filter "@sam-monorepo/collab..." --ignore-scripts

COPY tsconfig.base.json ./
COPY packages/database packages/database
COPY packages/domain packages/domain
COPY packages/wiki-editor packages/wiki-editor
COPY apps/collab apps/collab
RUN pnpm --filter "@sam-monorepo/collab..." run build
# Materializes the server with only its production dependencies (including
# the injected workspace packages) into a standalone directory. Everything
# is already built, so dependency build scripts are skipped — without
# --ignore-scripts pnpm fails on the workspace packages' postinstall
# scripts, which are not in allowBuilds.
RUN pnpm --filter "@sam-monorepo/collab" deploy --prod --ignore-scripts /deploy

FROM dhi.io/node:26.15.0-alpine3.23@sha256:1b565d4b6b49948f64f5c6275d025ca18ca22acdc3791129c2651bbf3b24df24
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /deploy ./

EXPOSE 5210
CMD ["node", "dist/index.js"]
