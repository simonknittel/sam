# Login service

The OAuth authorization server of SAM for the MCP clients and the desktop companion. For its clients, tokens and endpoints, see [Login service](../../../docs/architecture/login-service.md).

The library `oidc-provider` implements the protocol. This host connects it to the rules in `packages/application/src/oauth` and adds the login with Discord and the pages.

## Modules

| File                          | Content                                                                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`, `src/main.ts` | The entry point: the environment (`src/env.ts`), OpenTelemetry (`src/telemetry.ts`), then the composition, the start and the controlled stop |
| `src/applicationContext.ts`   | The composition root: the only module with the Prisma client                                                                                 |
| `src/createServer.ts`         | The Fastify server. It lists the public paths of the library, and starts each authorization request without an earlier session.              |
| `src/createProvider.ts`       | The configuration of the library: only what the clients of SAM need                                                                          |
| `src/providerStorage.ts`      | The storage of the library: the codes and the refresh tokens (`providerRecords.ts` of `application`), and the grants                         |
| `src/interactionRoutes.ts`    | The login and the consent                                                                                                                    |
| `src/discordLogin.ts`         | The OAuth client of Discord                                                                                                                  |
| `src/pages/`                  | The pages: HTML without a script                                                                                                             |
| `test/fakeDiscord.ts`         | The Discord of the tests and of the local stack (`dev/runFakeDiscord.ts`)                                                                    |

## Rules

- Turn off a feature of `oidc-provider` that no client uses. The default of `devInteractions` is on, and its pages accept each password.
- A new path of the library must be in `PROVIDER_ROUTES`.
- The pages have the look of SAM. `src/pages/style.ts` copies the values of the components of the app, thus a change of the design needs both.
- The pages have no script. The box of a tool group works with CSS, and the server applies it.
- The header `form-action` of the consent page must permit the address of the client, because a browser also checks the redirect after the form.

## Commands

Run the commands in `pnpm-monorepo/apps/auth`.

- `pnpm run dev`: starts the service with the variables of `.env`, and starts it again after a change.
- `pnpm run fake-discord`: starts the fake Discord of the local stack.
- `pnpm run typecheck`, `pnpm run build`.
- `pnpm test`: the integration tests connect clients to a service with a PostgreSQL container (Docker must run).
