# Code structure

This document tells where the code lives and the rules that keep the direction. Update it when a package, a layer or a rule changes.

## Layout

The monorepo (`pnpm-monorepo`) has two groups of workspace packages.

### Hosts (`apps/*`)

A host is a deployable program. It owns its runtime, its configuration and its entry points.

| Host | Runtime | Role |
| - | - | - |
| `apps/app` | Next.js container | The web app: pages, server actions, tRPC, route handlers and the login (next-auth) |
| `apps/api` | Node.js container | The API service (Fastify). It runs the use cases of the modules that moved out of the Next.js app (see [Inside the API service](#inside-the-api-service)). |
| `apps/auth` | Node.js container | The [authentication service](./authentication-service.md) (Fastify and `oidc-provider`): the OAuth authorization server of the MCP clients and the desktop companion |
| `apps/lambda` | AWS Lambda | The scheduled jobs and the delivery of the notifications and emails (see [Lambda functions](./systems.md#lambda-functions)) |
| `apps/collab` | Node.js container | The realtime backend of the wiki (Hocuspocus) |
| `apps/relay` | Node.js container | The relay service of the [Remote Control Program](./remote-control-program/README.md#relay) |
| `apps/scripts` | Node.js | Maintenance scripts (see its [README](../../pnpm-monorepo/apps/scripts/README.md)) |
| `apps/playwright` | Node.js | The end-to-end test suite with its own stack (see its [README](../../pnpm-monorepo/apps/playwright/README.md)) |

### Shared packages (`packages/*`)

| Package | Layer | Content | Depends on |
| - | - | - | - |
| `database` | infrastructure | The Prisma schema, the migrations and the generated client | — |
| `changelog` | infrastructure | The [changelog entries](../development/code-conventions.md#changelog-entries) with their images, and their parser. In an entry point of its own (`/node`): the reader of the files. | `domain` |
| `domain` | domain | The rules and helpers that more than one host uses, with one folder in `src/` for each feature | `database` (types) |
| `emails` | domain | The email templates | — |
| `wiki-editor` | domain | The Tiptap schema of the wiki content, text extraction, the Markdown renderer and parser | — |
| `api-contract` | interface adapter | The Zod schemas of the inputs and outputs, the messages and the typed errors. In entry points of their own: the routes of the API service (`/routes`) and their client (`/client`). It also runs in the browser, thus it has no Prisma client. | `domain` |
| `application` | use cases | The use cases, the actor, and the application context with its ports (see the [package README](../../pnpm-monorepo/packages/application/README.md)) | `api-contract` (without the routes and the client), `database`, `domain`, `wiki-editor`. Never `infrastructure` or `mcp`. |
| `infrastructure` | infrastructure | The shared implementations of the ports of `application` (see the [package README](../../pnpm-monorepo/packages/infrastructure/README.md)) | `application` (the port types), `domain` (types and the names of the realtime channels), `wiki-editor` (the types of the collab tokens), `database`, the clients of the external services |
| `mcp` | interface adapter | The [MCP server](./mcp-server.md): the tools, the skills, the request handler and the files for AI agents | `api-contract`, `application`, `domain`, `database` |
| `remote-control-program-runtime` | interface adapter | The core of the [browser runtime](./remote-control-program/README.md#browser-runtime) of the Remote Control Program. No `next` and no `react`. | `domain` |

Six callers use the use cases of `application`: the Next.js app, the API service, the MCP server (which the API service mounts at `/mcp`), the authentication service, the Lambda functions and the relay service. Each caller has a composition root that builds its `ApplicationContext`. A port that a host does not have is null there.

### Inside the Next.js app

`apps/app/src/modules/<feature>/` holds the code of a feature: `queries/` (reads), `actions/` (server actions, the writes), `components/`, `utils/`. `apps/app/src/app/` holds the routes and the pages, which compose the modules.

Three modules are adapters of the packages, not features:

- `modules/application`: the composition root. It also maps the session to the actor of the use cases, and the typed errors to the responses of the app.
- `modules/oauth`: the OAuth login for the installed versions of the desktop companion that do not know the [authentication service](./authentication-service.md#clients).
- `modules/mcp-settings`: the app KI-Agenten.

Each feature module has a thin wrapper per query or action: it builds the actor from the session, calls the use case, and does the app-specific parts (React `cache()`, `FormData` parsing, translations, `refresh()`, `forbidden()`).

**The app manifest.** `modules/apps/utils/INTEGRATED_APPS.tsx` configures each app in one entry, for example its tile, its access rule, its tabs and its create forms. The start page, Ctrl+K and the navigation read it. The server resolves what the viewer may use and gives only that to the client. Each page of an app calls `authorizeAppPage()` with the id of the app, and keeps its own checks of tabs and items. The external apps are not in the manifest: they come from the database.

**The modules of the API service.** The use cases of some modules run in the API service. Their queries use `getRequestApiClient()`, their tRPC procedures use `getApiClient()`, and their actions use `apiRequest` of `createUseCaseAction()`. The browser never calls the service. The ESLint configuration object `api-service-only` in `apps/app/eslint.config.mjs` has the list of these modules, and stops them from importing `application`.

**The Prisma rule.** Only the composition root (`modules/application`) and the auth zone (`modules/auth/server`) use the Prisma client. The ESLint configuration object `use-cases-only` in `apps/app/eslint.config.mjs` enforces this. Types from `@sam-monorepo/database/client` and enums from `@sam-monorepo/database/browser` are permitted.

### Inside the API service

The API service holds only host code. A route of `api-contract` gives the path, the schemas and the answer, and the service connects it to one use case (see its [README](../../pnpm-monorepo/apps/api/README.md)).

- **Two surfaces.** `/v1` is the public API. All its routes share this version, and it only gets additions: new routes, optional parameters, fields and enum values. A route that gets a replacement stays for at least 3 months. Until the first external app uses it, `/v1` is a preview and can change. `/internal` is only for the hosts of this repository and can change with each release (see [API service](../development/releasing.md#api-service)).
- **Public paths.** The [MCP server](./mcp-server.md), the files for AI agents, the connection tokens of the desktop companion and their OAuth metadata are not in `api-contract`. Like the health check and the OpenAPI document, they need no credential of a host: they are open, or need an access token of the [authentication service](./authentication-service.md) (see [Zones](../../pnpm-monorepo/apps/api/README.md#zones)).
- **Authentication.** Each request of a route of `api-contract` has the credential of the calling host and the session token of the user. The service makes the actor itself from the session, also for admin mode and an assumed user. It never trusts a user id of the caller.
- **Errors** are problem details (RFC 9457). The client makes the typed errors of `application` from them again.

The test `apps/api/src/boundaries.test.ts` enforces the Prisma rule.

### Inside the Lambda functions

The Lambda functions hold only host code, for example the composition root (`common/createApplicationContext.ts`), the logger, the parse of the triggers and the transports of the notifications. Each job is a use case of `application`. `email-function` calls no use case.

The spans of the use cases are lost here: the functions use the no-op tracer of OpenTelemetry, and X-Ray covers only the handlers and the jobs.

**The Prisma rule.** Only the composition root uses the Prisma client. The test `apps/lambda/src/boundaries.test.ts` enforces this. It also fails on an integration test in the Lambda functions, because all integration tests of the jobs are in `application`.

### Inside the relay service

The relay service holds only host code: the composition root (`applicationContext.ts`), the WebSocket server, the internal endpoints, the limits and the delivery to Soketi (see its [README](../../pnpm-monorepo/apps/relay/README.md)). It has no session: it builds the actor of each connection from its token. The test `apps/relay/src/boundaries.test.ts` enforces the Prisma rule.

### Inside the authentication service

The authentication service holds only host code: the composition root (`applicationContext.ts`), the adapter between the library `oidc-provider` and the use cases, and the pages (see its [README](../../pnpm-monorepo/apps/auth/README.md)). The test `apps/auth/src/boundaries.test.ts` enforces the Prisma rule.

### Outside of the monorepo

| Location | Content |
| - | - |
| The repository [`sam-desktop-companion`](https://github.com/simonknittel/sam-desktop-companion) | The [desktop companion](./remote-control-program/README.md#desktop-companion): a Rust program and a runtime of the Remote Control Program |
| `remote-control-program-definitions/` | The export of the shared definitions for the desktop companion (see its [README](../../remote-control-program-definitions/README.md)) |
| `remote-control-program-fixtures/` | The shared test data of the TypeScript and the Rust implementations (see its [README](../../remote-control-program-fixtures/README.md)) |

A change of the protocol, the catalog, the patterns or the shared test data goes into SAM first (decision 32 of the [Remote Control Program](./remote-control-program/README.md#decisions)).

## The dependency rule

The direction follows Clean Architecture. The rules of the organization and the use cases of the system are independent of the hosts. A host is a thin adapter: it authenticates, builds the actor and the context, calls a use case, and shapes the response for its transport.

```mermaid
flowchart TB
  subgraph hosts [Hosts]
    app["apps/app (Next.js)"]
    api["apps/api"]
    auth["apps/auth"]
    lambda["apps/lambda"]
    relay["apps/relay"]
  end

  subgraph adapters [Adapters]
    nextAdapters["Server actions, tRPC, route handlers"]
    client["packages/api-contract (client)"]
    apiRoutes["Routes of the API service"]
    authPages["Pages and storage of the authentication service"]
    lambdaHandlers["Lambda handlers"]
    relayServer["WebSocket server and internal endpoints"]
    mcp["packages/mcp"]
    runtime["packages/remote-control-program-runtime"]
  end

  subgraph useCases [Use cases]
    application["packages/application"]
    contract["packages/api-contract (schemas)"]
  end

  subgraph domain [Domain]
    domainPackages["packages/domain, emails, wiki-editor"]
  end

  subgraph infrastructure [Infrastructure]
    infrastructurePackage["packages/infrastructure (adapters)"]
    database["packages/database (Prisma)"]
    changelog["packages/changelog"]
  end

  app --> nextAdapters
  api --> mcp
  app --> mcp
  app --> runtime
  app --> client
  api --> apiRoutes
  auth --> authPages
  auth --> mcp
  lambda --> lambdaHandlers
  relay --> relayServer
  nextAdapters --> application
  client -. HTTP .-> apiRoutes
  apiRoutes --> application
  authPages --> application
  application --> contract
  lambdaHandlers --> application
  relayServer --> application
  mcp --> application
  app --> infrastructurePackage
  api --> infrastructurePackage
  auth --> infrastructurePackage
  lambda --> infrastructurePackage
  relay --> infrastructurePackage
  infrastructurePackage -. port types .-> application
  infrastructurePackage -. types .-> domainPackages
  infrastructurePackage --> database
  app --> changelog
  api --> changelog
  changelog --> domainPackages
  application --> domainPackages
  application --> database
  runtime --> domainPackages
  domainPackages --> database
```

Dependencies point downwards only. The exceptions are the dotted edges: `infrastructure` imports the port types of `application` and the types of `domain` and `wiki-editor`, so that each host can pass the implementations to the use cases. A package never imports a host. `application` never imports `infrastructure`, `mcp` or `next`. `domain` never imports `application`.

Each package except `database` and `emails` (they have no test runner) has the test `src/boundaries.test.ts`. The test fails on an import of a host, of a package that the package must not use, of `next`, `react`, `server-only` or of a module of the app (`@/…`). It also fails when the `@sam-monorepo/*` entries of the `package.json` are not exactly the column "Depends on" of the table of the packages.

### The layers

- **Domain** (`domain`, `emails`, `wiki-editor`): the rules, without other I/O than the database. The packages create no database client and read no environment. A function that reads or writes the database takes the client or the transaction of its caller, for example a row lock or a transaction step. Prisma types and selects are permitted. `wiki-editor` is a separate package, because inside `domain` it would pull Tiptap into the Lambda functions. `emails` is a separate package, because email templates are presentation, not rules.
- **Use cases** (`application`): `(context, actor, input) => output`, with the context and its ports as the [package README](../../pnpm-monorepo/packages/application/README.md) describes them. The use cases check the permissions, thus a new host cannot forget a check. The schemas of their inputs and outputs are in `api-contract` for the modules of the API service, and next to the use case for the others. The use cases call Prisma directly; there are no repository ports. This is the one intentional break of the dependency rule.
- **Adapters**: the server actions and tRPC procedures of the Next.js app, the routes of the API service, the pages and the storage of the authentication service, the MCP tools and request handler, the Lambda handlers, the WebSocket server and the internal endpoints of the relay service. They parse the transport-specific input, call the use cases and map the typed errors. The browser runtime (`remote-control-program-runtime`) is an adapter that calls no use case: it sends the data of the game to the relay service.
- **Infrastructure** (`database`, `changelog`, `infrastructure`): the Prisma schema and client, the changelog entries, and the shared implementations of the ports. Each host composes the implementations in its composition root.
- **Hosts**: the deployables. Each host has one composition root and its own tracer. The API service, the authentication service and the relay service share the logger, the start and the controlled stop (`createJsonLogger()` and `hosting/` of `infrastructure`).

The names of Clean Architecture and their locations in the code:

| Clean Architecture                                           | In the code                                                                                                                                                                                 |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entity                                                       | The Prisma models of `database` and the rules of `domain`                                                                                                                                   |
| Use case                                                     | A function of `application` with the signature `(context, actor, input) => output`                                                                                                          |
| Request model and response model (Data Transfer Object, DTO) | The Zod input schema and the output type of a use case                                                                                                                                      |
| Port                                                         | A field of `ApplicationContext` ([`context.ts`](../../pnpm-monorepo/packages/application/src/context.ts))                                                                                   |
| Driven adapter                                               | The implementations of the ports in `infrastructure` and in the composition roots                                                                                                           |
| Driving adapter                                              | The server actions, the tRPC procedures and the route handlers of the Next.js app, the routes of the API service, the MCP tools, the Lambda handlers, the WebSocket server and the internal endpoints of the relay service |
| Composition root                                             | `apps/app/src/modules/application`, `apps/api/src/applicationContext.ts`, `apps/auth/src/applicationContext.ts`, `apps/lambda/src/common/createApplicationContext.ts` and `apps/relay/src/applicationContext.ts`                                                         |

## Open items

- **The API service as the only backend.** The other modules, the login and the Lambda functions move out of the Next.js app and AWS (issues [#1643](https://github.com/simonknittel/sam/issues/1643), [#2360](https://github.com/simonknittel/sam/issues/2360), [#2361](https://github.com/simonknittel/sam/issues/2361) and [#2362](https://github.com/simonknittel/sam/issues/2362)).
- **OpenTelemetry in the Lambda functions** (see [Inside the Lambda functions](#inside-the-lambda-functions)). The X-Ray SDK is in maintenance mode.
