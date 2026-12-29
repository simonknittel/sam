# Infrastructure

This package holds the shared implementations of the ports of the use cases. The ports are the fields of `ApplicationContext` in [`application/src/context.ts`](../application/src/context.ts). Each host composes the implementations in its composition root: the Next.js app in `apps/app/src/modules/application`, the API service in `apps/api/src/applicationContext.ts`, the Lambda functions in `apps/lambda/src/common/createApplicationContext.ts`, and the relay service in `apps/relay/src/applicationContext.ts`.

## Exports

| Export                                                           | Port                                                                                                                                      |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `createPrismaAuditWriter`                                        | `audit`                                                                                                                                   |
| `createEventBridgeNotificationTrigger`                           | `notifications`                                                                                                                           |
| `createEventBridgeEmailRequester`                                | `email`: one `EmailRequested` event for the email function                                                                                |
| `createEventBridgeEmitter`                                       | none: it sends the events of the trigger and the other events of the hosts                                                                |
| `createEventBridgeClient`                                        | none: the client of the emitter, with timeouts                                                                                            |
| `createDiscordGateway`                                           | `discord`                                                                                                                                 |
| `createCollabClient`                                             | `collab`                                                                                                                                  |
| `createLiveChangelog`                                            | `liveChangelog`: the tracked changelog entries of the live app                                                                            |
| `createTrackedChangelogEntriesAnswer`                            | none: the answer of the app that `createLiveChangelog` reads                                                                              |
| `createChangelogSource` (entry point `/changelog-source`)        | `changelog`: the entries of the package `changelog`, for a host without the Next.js app. It reads files.                                  |
| `toChangelogEntrySources`, `toTrackedChangelogEntries`           | none: the entries as the port `changelog` lists them, for the Next.js app                                                                 |
| `createS3Storage`                                                | `storage`: [`FileStorage`](../application/src/ports/storage.ts)                                                                           |
| `createS3Client`                                                 | none: the client of the storage, with timeouts, for an R2 account or an explicit endpoint                                                 |
| `createConfiguredS3Storage`                                      | `storage` from the settings of a host: an endpoint, an R2 account, or null without both                                                   |
| `createClientMetadataFetcher`                                    | `clientMetadata`: [`ClientMetadataFetcher`](../application/src/ports/clientMetadata.ts)                                                   |
| `createPusherRealtimeServer`                                     | `realtime`: the termination of the connections of a user, the events to the private channel of a citizen                                  |
| `createPusherClient`                                             | none: the client of the realtime server (Pusher Channels or Soketi), with a timeout. The app also signs the subscriptions with it.        |
| `getPusherServerAddress`                                         | none: the address of the realtime server for the requests of a host                                                                       |
| `createRelayClient`                                              | `relay`: the internal endpoints of the relay service of the Remote Control Program                                                        |
| `createSigningKeyReader`                                         | `signingKey`: reads the key of `EMBED_JWT_PRIVATE_KEY` at the first call                                                                  |
| `createRemoteKeySet`                                             | `connectionTokenVerificationKey`, `accessTokenVerificationKey`: the key set of the service that signs the tokens                          |
| `verifyRelayInternalRequestToken`                                | none: the check of the tokens of the internal endpoints, for the relay service (with `RELAY_INTERNAL_PATHS` and `RelayInternalOperation`) |
| `createMeilisearchSearchEngine`                                  | `searchEngine` (see [Search](../../../docs/architecture/search.md))                                                                       |
| `createMeilisearchSearchIndex`                                   | `searchIndex`                                                                                                                             |
| `createMeilisearchClient`                                        | none: the HTTP client of the two adapters, with a timeout                                                                                 |
| `createJsonLogger`                                               | `log`: JSON lines on the standard output, for the API service and the relay service                                                       |
| `createUnleashFlags`                                             | none: the Unleash flags in memory, for the kill switches of a host without the Next.js app                                                |
| `createDiagLogger`                                               | none: writes the reports of the OpenTelemetry SDK with the logger                                                                         |
| `isDatabaseAvailable`                                            | none: the database query of a health check                                                                                                |
| `exitOnUnhandledErrors`, `readEnvironmentOrExit`, `stopOnSignal` | none: the start and the controlled stop of the API service and of the relay service                                                       |

## Rules

- **No host imports.** Never import a host package (for example `@sam-monorepo/app`), a module of the app (`@/…`), `@sam-monorepo/mcp`, `next`, `next/*`, `react`, `react-dom` or `server-only`. The test `src/boundaries.test.ts` fails on such an import. The package can import `@sam-monorepo/application` (for the port types), `@sam-monorepo/changelog`, `@sam-monorepo/domain` (for the types and the names of the realtime channels), `@sam-monorepo/wiki-editor` (only the types of the collab tokens; the tests also use its parsers) and `@sam-monorepo/database`.
- **Options from the host.** A factory gets each service and each value from its options, for example the Prisma client, the logger and the ARN of the event bus. The package reads no environment variables.
- **One behavior for all hosts.** When two hosts need a different behavior, the host wraps the implementation. Example: the app wraps the EventBridge emitter in a trace span, and the Lambda functions use it as it is.
