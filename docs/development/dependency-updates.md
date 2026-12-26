# Dependency updates

Update the dependencies manually. Use only versions that are 7 days old or older, except for a security update. pnpm examines the age of the npm packages (see the comments in [pnpm-workspace.yaml](../../pnpm-monorepo/pnpm-workspace.yaml)). For the container images, the GitHub Actions and Terraform, examine the release date yourself.

For a major update of Node.js, see [Node.js major update](./releasing.md#nodejs-major-update).

## Held versions

Do not update these dependencies without the related work:

- **OpenTelemetry: SDK 2.x.** Keep the `@opentelemetry/*` packages with a `2.x` version below `3.0.0`, the packages with a `0.x` version below `0.300.0`, `@opentelemetry/instrumentation-aws-sdk` below `0.79.0`, `@opentelemetry/instrumentation-undici` below `0.34.0`, and `@opentelemetry/api` below `1.10.0`. The newer versions belong to the SDK 3.x. Migrate all packages together, because a part of the packages mixes the SDK 2.x and 3.x. Do not use `0.300.0`: its ESM build of `@opentelemetry/instrumentation-http` [breaks the app on Vercel](https://github.com/open-telemetry/opentelemetry-js/issues/7229).
- **marked: the major version of `@tiptap/markdown`.** `packages/wiki-editor` gives its own instance of marked to `@tiptap/markdown`. `pnpm why -r marked` shows the version of `@tiptap/markdown`.
- **prosemirror-view: `1.42.6`.** An override in `pnpm-workspace.yaml` holds this package, which `@tiptap/pm` installs. From `1.43.0`, the wiki editor ignores a selection key (for example Home) that follows immediately after a click: it moves the caret back to the position of the click. `wiki-block-menu.spec.ts` finds this problem. Remove the override when the test passes with a newer version.
- **TimescaleDB: the version of the deployed databases.** The local and test databases must not run a newer version. Update the image only together with the deployed servers.

## Versions in more than one file

No check finds a difference between these files. Update them together:

- **Container images of [compose.yml](../../compose.yml):** `pnpm-monorepo/apps/playwright/setup/stack.ts`, `pnpm-monorepo/packages/application/test/postgres.ts` and `scripts/mirror-database-production-to-stage.sh` pin some of the same images.
- **Node.js:** `pnpm-monorepo/.nvmrc`, `pnpm-monorepo/apps/app/.vscode/launch.json` and the Dockerfiles of the collab server and the relay service.
- **ESLint:** `eslint`, `eslint-config-prettier` and `typescript-eslint` in `pnpm-monorepo/package.json` and in `pnpm-monorepo/apps/app/package.json`. `typescript-eslint` also has an override in `pnpm-workspace.yaml`.
- **pnpm:** `packageManager` in `package.json` and in `pnpm-monorepo/package.json`.
- **`next-devtools-mcp`:** `.mcp.json` and `pnpm-monorepo/apps/app/.vscode/mcp.json`.

## Known problems

- **The `pnpm audit guard` step fails.** This step runs before all other steps of a job. Thus it can hide other failures. After you repair it, look for more failures. The step is also part of the Lambda job of the Release workflow: a new critical advisory blocks each release (the level is `audit.level` in `pnpm-workspace.yaml`).
- **Two versions of `@tiptap/core`.** The tiptap packages require exact versions of each other. Update all `@tiptap/*` packages to the same version. Otherwise the postinstall script of `packages/wiki-editor` fails with "Two different types with this name exist".
- **Two versions of `prosemirror-view` after a tiptap update.** The postinstall script of `packages/wiki-editor` fails with `TS2322` for `DecorationSet`. Run `pnpm dedupe` in `pnpm-monorepo`.
- **An update passes CI, but the app fails on Vercel with `Cannot find module`.** The Playwright stack runs `next start` with the full `node_modules`. A function on Vercel has only the files that the build traced. Thus the tests cannot find a server package that loads a dependency in a manner that the build cannot trace. Example: an ESM build that loads a package through `createRequire`. When the release notes of a server package tell about a new build or module format, push the update to a `feature/*` branch and open the preview deployment before the release. If the package has the defect, hold its version until a release corrects it, and add it to [Held versions](#held-versions).
- **`gameTelemetryProto.test.ts` of `packages/domain` fails after an update of a `@bufbuild/*` package.** The generated code of the Game Telemetry contains the version of `protoc-gen-es`. Update `@bufbuild/protobuf`, `@bufbuild/protoc-gen-es` and `@bufbuild/protoplugin` to the same version, and run `pnpm run generate` in `pnpm-monorepo/packages/domain`.
- **Each Playwright test fails with `Executable doesn't exist` after an update of `@playwright/test`.** Install the browser of the new version: run `pnpm --filter @sam-monorepo/playwright exec playwright install chromium` in `pnpm-monorepo`.

`pnpm why -r <package>` shows all versions of a package.

## Manual steps

- pnpm adds entries to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`, but it does not remove them. Remove an entry when its version is older than 7 days.
