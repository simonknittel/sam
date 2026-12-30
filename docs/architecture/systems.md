# Systems

This document shows the systems that SAM consists of, their responsibilities and their connections. Update it when a system or a connection changes. For the code of our own systems, see [Code structure](./code-structure.md).

## Overview

```mermaid
%%{init: {"flowchart": {"nodeSpacing": 40, "rankSpacing": 140}}}%%
flowchart LR
  subgraph clients [Clients]
    companion["<b>Desktop companion</b><br/>connects the game client"]
    browser["<b>Browser</b><br/>shows the web app"]
    agents["<b>AI agents</b><br/>use the MCP tools"]
  end

  subgraph own [Our own systems]
    grafana["<b>Grafana</b><br/>statistics<br/>dashboard"]
    relay["<b>Relay service</b><br/>live data and actions<br/>of the game client"]
    collab["<b>Collab server</b><br/>realtime editing<br/>of the wiki"]
    lambda["<b>Lambda functions</b> (AWS)<br/>scheduled jobs,<br/>notifications, emails"]
    app["<b>Next.js app</b><br/>pages, login"]
    api["<b>API service</b><br/>use cases of some<br/>modules, MCP server"]
    auth["<b>Authentication service</b><br/>login of the clients"]
  end

  subgraph infrastructure [Infrastructure services]
    database[("<b>PostgreSQL</b><br/>all data of SAM")]
    meilisearch[("<b>Meilisearch</b><br/>search index")]
    unleash["<b>Unleash</b><br/>feature flags"]
    alloy["<b>Alloy</b><br/>OpenTelemetry:<br/>traces, metrics"]
    soketi["<b>Soketi</b><br/>realtime messages<br/>to the browsers"]
  end

  subgraph external [External services]
    storage[("<b>Object storage</b><br/>uploaded files")]
    discord["<b>Discord</b><br/>login and events"]
    mailgun["<b>Mailgun</b><br/>emails"]
    webPush["<b>Web push<br/>services</b><br/>notifications"]
  end

  relay --> soketi
  grafana --> database
  app --> database
  app --> api
  api --> database
  relay --> database
  lambda --> database
  browser --> grafana
  lambda --> soketi
  browser --> relay
  app --> alloy
  browser --> collab
  lambda --> meilisearch
  app --> meilisearch
  collab --> database
  app --> unleash
  browser --> app
  lambda --> webPush
  companion --> relay
  lambda --> mailgun
  lambda --> discord
  agents --> api
  agents --> auth
  companion --> auth
  auth --> database
  auth --> discord
  relay --> alloy
  app --> discord
  app --> storage
```

An arrow points from the system that sends the requests to the system that answers them. The diagram shows only the main connections and the main external services. The sections below also give the others.

Mermaid selects the positions from the sequence of the lines. After a change, make sure that no arrow runs behind a box.

## Our own systems

| System | Responsibility | More information |
| - | - | - |
| Next.js app | The web app with its login. It gives the signed tokens with which the collab server, the relay service and Grafana identify a user of the app. It also calls the collab server and the relay service, for example to disconnect a banned user. | [Inside the Next.js app](./code-structure.md#inside-the-nextjs-app) |
| API service | Runs the use cases of the modules that moved out of the Next.js app, and the MCP server. It also gives the desktop companion its tokens for the relay service. | [Inside the API service](./code-structure.md#inside-the-api-service), [MCP Server](./mcp-server.md) |
| Authentication service | The OAuth authorization server for the AI agents and the desktop companion. | [Authentication service](./authentication-service.md) |
| Lambda functions | All work that no user waits for: the scheduled jobs, and the delivery of notifications and emails. | [Lambda functions](#lambda-functions) |
| Collab server | Synchronizes a wiki page between all users who have it open, and saves its content. | [Collab server](../development/releasing.md#collab-server) |
| Relay service | Receives the data of the game clients, stores it and gives it to the viewers. Sends the actions to the game clients. | [Remote Control Program](./remote-control-program/README.md) |
| Grafana | An instance only for SAM. Its dashboard is in a frame on the statistics page, and reads only the views of the schema `statistics`. | [Set up a Grafana](../development/setup-test-and-production.md#9-optional-set-up-a-grafana-for-the-statistics-dashboard) |

## Infrastructure services

| System | Responsibility | More information |
| - | - | - |
| PostgreSQL | The one source of all data, without the content of the uploaded files. The extension TimescaleDB stores the time series. | [Set up a PostgreSQL database](../development/setup-test-and-production.md#1-set-up-a-postgresql-database) |
| Meilisearch | The index of the search: a copy of the content of the database, which a Lambda function updates. It does not know the permissions. | [Search](./search.md) |
| Soketi | Sends realtime messages to the open browsers: new notifications, the live data of the Remote Control Program, and the notice about a new release. Each browser keeps a connection to it. | [Release workflow](../development/releasing.md#release-workflow) |
| Alloy | Receives the telemetry and passes it on to the monitoring: the traces of the app, of the API service and of the authentication service, and the metrics and the traces of the relay service. These systems write their logs to the output of the container. The Lambda functions do not use Alloy: their logs and traces are in CloudWatch and X-Ray of AWS. | [Tracing and logs](../development/setup-local-machine.md#tracing-and-logs-opentelemetry) |
| Unleash | The feature flags, also the switches that turn off a feature in an emergency. The app, the API service, the authentication service and the relay service read them. | |

## Lambda functions

```mermaid
flowchart LR
  app["<b>Next.js app</b>"]
  api["<b>API service</b>"]

  subgraph jobs [Scheduled jobs]
    midnight["<b>midnight-automations</b><br/>salaries, daily statistics,<br/>clean-up"]
    frequent["<b>frequent-automations</b><br/>reminders, greetings and<br/>changelog entries"]
    discordEvents["<b>scrape-discord-events</b><br/>imports the events<br/>of Discord"]
    searchIndex["<b>search-index</b><br/>updates the search index"]
  end

  bus["<b>EventBridge and SQS</b><br/>queue of the requests"]

  subgraph delivery [Delivery]
    router["<b>notification-router</b><br/>finds the recipients"]
    email["<b>email-function</b><br/>fills the templates"]
  end

  soketi["<b>Soketi</b>"]
  webPush["<b>Web push services</b>"]
  mailgun["<b>Mailgun</b>"]
  meilisearch[("<b>Meilisearch</b>")]

  app & api --> bus
  midnight & frequent & discordEvents --> bus
  frequent -->|new changelog entries| app
  bus --> router & email
  router --> soketi & webPush
  email --> mailgun
  searchIndex --> meilisearch
```

- The app, the API service and the jobs never send a notification or an email directly. They send a request to EventBridge, and a failed delivery starts again from the queue.
- A table in DynamoDB holds the ids of the processed requests, so that a repeated request does not send a message twice.
- All functions except `email-function` use PostgreSQL. `midnight-automations` also deletes the unused files in the object storage.
- The schedules and the queues are in [`terraform/`](../../terraform/README.md).

## External services

| Service | Use |
| - | - |
| Object storage | Holds the uploaded files. The browser uploads and downloads them directly, with a signed URL of the app for the upload. At the moment, this is Cloudflare R2. The app also supports each other storage that is compatible with S3, but the clean-up in `midnight-automations` supports only R2. |
| Discord | The login of the users, in the app and in the authentication service. The app and the API service publish events of SAM to Discord, and a Lambda function imports the events of Discord. |
| Mailgun | Sends the emails. |
| Web push services | The services of the browser vendors. They deliver a notification also when SAM is not open. |
| OpenAI-compatible API | Suggests names for new roles. |
| Website of Star Citizen | Gives the logos of the organizations. |
| Plausible | Counts the visits of the pages. |
