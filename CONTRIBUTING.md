# Contributing

- [Development](./docs/development/README.md): the guides for the setup, the releases and the changes of the repository
- [Code conventions](./docs/development/code-conventions.md)
- [Architecture](./docs/architecture/README.md): the systems, the structure of the code and the design of the features

## Run the tests

Run the unit tests and the integration tests of one package from `pnpm-monorepo`:

```sh
pnpm --filter @sam-monorepo/<package> run test
```

These packages have tests: `api`, `api-contract`, `app`, `application`, `auth`, `changelog`, `domain`, `infrastructure`, `lambda`, `mcp`, `relay`, `remote-control-program-runtime` and `wiki-editor`. The integration tests of `api`, `application`, `auth` and `relay` start a database container, thus Docker must run.

Do not set `VITEST_MAX_WORKERS` for `api`, `application`, `auth` and `relay`. The files of their integration tests share one database and must run one after the other. The variable overrides `fileParallelism: false`, and then many tests fail with foreign key errors and write conflicts.

For the end-to-end tests, see the [Playwright README](./pnpm-monorepo/apps/playwright/README.md).

After an intended change of a public route, update the committed OpenAPI document. Its diff shows what changes for the external apps:

```sh
pnpm --filter @sam-monorepo/api exec vitest run --update src/openApiDocument.integration.test.ts
```

## Format the code

Run `pnpm run format` from `pnpm-monorepo` before you commit. The workflow "Validate app" checks only the format of `apps/app`.

## Commit messages

Commit messages must follow [Conventional Commits](https://www.conventionalcommits.org/).

## GitHub workflows

| Workflow | Purpose |
| - | - |
| Validate app | Lint, format, unit tests, integration tests and type check |
| Playwright tests | The full end-to-end suite against its own stack |
| CodeQL | The security analysis of the TypeScript code and the workflows. [`.github/codeql`](./.github/codeql) excludes the tests and has the models for libraries that CodeQL does not know. |
| ESLint | Sends the lint findings of the whole monorepo to [code scanning](https://github.com/simonknittel/sam/security/code-scanning). Findings do not fail this workflow. The lint job of "Validate app" fails for errors in `apps/app`. |
| Validate commit messages | Examines the commit messages of a pull request. It is disabled in the settings of the repository. |
| Build collab server, Build relay server | See [Collab server](./docs/development/releasing.md#collab-server) and [Relay service](./docs/development/releasing.md#relay-service) |
| Release, Deploy Lambda functions | See [Releases](./docs/development/releasing.md) |
| Build Lambda functions | A part of the two workflows above |
| Production database migrations | See [Change the database schema](./docs/development/changing-database-schema.md) |
| terraform validate, terraform plan, terraform apply | See [Terraform](./terraform/README.md#usage) |
