# API service

The backend service of SAM. It runs the use cases of `@sam-monorepo/application` for the modules that moved out of the Next.js app. For its surfaces, its authentication and its errors, see [Inside the API service](../../../docs/architecture/code-structure.md#inside-the-api-service).

## Modules

| File                                  | Content                                                                                                                       |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                        | The entry point: the environment (`src/env.ts`), the start of OpenTelemetry (`src/telemetry.ts`), then `src/main.ts`          |
| `src/main.ts`                         | Composes the service, starts it, and stops it at `SIGTERM` and `SIGINT`                                                       |
| `src/applicationContext.ts`           | The composition root: the only module with the Prisma client                                                                  |
| `src/pendingWork.ts`                  | The running use cases, and the audit events and the notifications that a response does not wait for. The stop waits for them. |
| `src/createServer.ts`                 | The Fastify server with its plugins and its two zones                                                                         |
| `src/zones.ts`                        | The zones (see [Zones](#zones))                                                                                               |
| `src/public/`                         | The public paths: the MCP server, the OAuth metadata, the connection token of the desktop companion, the files for AI agents  |
| `src/authentication.ts`               | Makes the actor of a request of the contract. Parallel reads of one session share one lookup.                                 |
| `src/errorHandling.ts`                | Makes a problem from each error                                                                                               |
| `src/openApiDocument.ts`              | The OpenAPI document of `/v1` at `/v1/openapi.json`. `openapi/v1.json` is its committed copy.                                 |
| `src/registerRoute.ts`, `src/routes/` | Connects the routes of `@sam-monorepo/api-contract/routes` to the use cases                                                   |

## Zones

Each route belongs to one zone. The service does not start with a route outside of the zones.

| Zone        | Paths                                                          | Authentication                                                           | Errors                     |
| ----------- | -------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------- |
| First party | `/v1`, `/internal`                                             | The service credential of the host and the session of the user           | Problem details            |
| Public      | The paths in `src/public/`, `/health` and the OpenAPI document | None, or the access token of the authentication service for the resource | The errors of OAuth or MCP |

- An access token gives no access to the first-party zone, and the service credential gives no access to the MCP server.
- A new public path must also go into the list of the proxy (see [Set up the API service](../../../docs/development/setup-test-and-production.md#12-set-up-the-api-service)).
- The service verifies the access tokens with the key set of the authentication service. While it cannot read the key set, it answers 503.

## Add a route

1. Put the schemas of the input and of the output into `packages/api-contract/src/<feature>`, and define the route in `packages/api-contract/src/routes`. An output schema is not strict (see `ApiRoute`).
2. Register the route in `src/routes`.
3. For a public route, update the committed document (see [CONTRIBUTING.md](../../../CONTRIBUTING.md#run-the-tests)).
4. Call the route from the app: a query uses `getRequestApiClient()`, and an action uses `apiRequest` of `createUseCaseAction()`. When a full module moved, add it to `apiServiceModules` in `apps/app/eslint.config.mjs`.
5. Put a tile of a page into its own `ErrorBoundary` and `Suspense`, thus an outage of the service does not break the full page.

One page of the app must not send its requests one after the other: each request takes some milliseconds. Send them at the same time, or add one route that gives all data of the page.

## Commands

Run the commands in `pnpm-monorepo/apps/api`.

- `pnpm run dev`: starts the service with the variables of `.env`, and starts it again after a change.
- `pnpm run typecheck`, `pnpm run build`.
- `pnpm test`: the integration tests send real requests with the client of the contract to a service with a PostgreSQL container (Docker must run).
