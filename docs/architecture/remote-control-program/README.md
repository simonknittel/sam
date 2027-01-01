# Remote Control Program

> [!NOTE]
> The open work is in the [issues with the label `RCP`](https://github.com/simonknittel/sam/issues?q=is%3Aissue%20state%3Aopen%20label%3ARCP). When a plan or the code changes a decision, update this document. The details of the implementation are in the comments of the code.

The Remote Control Program connects the Star Citizen game client on the machine of a user with SAM. It moves the state of the game client (for example the health, the location or the log entries) to SAM. It moves actions from SAM to the game client, for example "open the doors of my ship". The user decides what leaves the machine, who in SAM can read it, and which actions the game client applies.

Documents in this folder:

| Document | Content |
| - | - |
| [Data flow](./data-flow.md) | An overview with diagrams: what happens where, from the game client to the screen of a viewer. |
| [The gRPC interface of the game client](./grpc-interface.md) | The findings about the gRPC server of the game client that its official documentation does not give. |

## Goals

- One structure for all interfaces to the game client: the log files, the gRPC interface and each new interface.
- Independent parts. A new connector, a new capability or a new control UI does not change the other parts.
- The owner decides at two levels: what leaves the machine, and who in SAM can read it or request actions.
- The owner decides separately who reads the live data and who reads the older data (decision 30).
- SAM keeps the uploaded data permanently for the history and for statistics (see [History](#history)).
- AI agents can read state and request actions through the [MCP server](../mcp-server.md).

## Non-goals

- No control of the computer outside the game. The Remote Control Program applies only named game actions from a catalog. It never applies free-form keyboard input, mouse input or text from SAM.
- No queue of actions for a machine that is offline.
- No access for admins to the data of a different owner without a grant of the owner (decision 4).
- No other games.

## Terms

| Term | Meaning |
| - | - |
| Owner | The citizen whose game client supplies the state and applies the actions. |
| Runtime | A program on the machine of the owner. It contains the connectors, the local access layer and the channel client. Examples: the browser runtime (a SAM tab), the desktop companion. |
| Interface | A way of the game client to give state or to accept actions. Examples: the log files, the gRPC interface. In this document, "interface" always means an interface of the game client. |
| Connector | A module of a runtime that uses one interface. It supplies capabilities. Examples: the log file connector, the gRPC connector. |
| Frame | One message of `TelemetryStream` of the gRPC interface, as the game client sends it (see [TelemetryStream](./grpc-interface.md#telemetrystream)). |
| Game version | `Version` of `build_manifest.id` of an environment folder, for example `4.10.201.48085` (see [Game build](./grpc-interface.md#game-build)). |
| Mapping | The definitions of the fields and the rules that give the values of the states from the frames of a range of game versions (see [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames)). |
| Raw frame | A frame that the relay stores without a change (see [History](#history)). |
| Frame block | Some frames of one runtime in the order of their arrival, compressed together. |
| Period | A time in which a runtime observed the game without a gap (see [History](#history)). |
| Capability | A typed and versioned contract for one type of data or one action. All parts share one catalog of capabilities. There are three kinds: state, feed and action. |
| Channel | The transport of a capability between a runtime and the relay, or between the relay and a consumer. It has a direction. |
| Relay | The part of SAM that receives the data of the runtimes, stores it, applies the remote access layer, gives the data to the consumers and sends the action requests to the runtimes. |
| Local access layer | The rules in a runtime: which data leaves the machine, and which actions the runtime applies. |
| Remote access layer | The grants in SAM: who, other than the owner, can read the data of a capability or request an action. |
| Live window | The last 8 hours before the current time of the relay. It is the same for all capabilities (decision 31). |
| Live data | The data whose time of the observation is inside the live window. |
| Older data | The stored data whose time of the observation is before the live window. |
| Grant | One decision of the owner in the remote access layer: a grantee, capabilities and an operation. The operation gives the kind of the grant (see [Remote access layer](#remote-access-layer)). |
| Live grant | A grant with the operation `read` and a validity period. It gives the live data of its validity period (decision 8). |
| History grant | A grant with the operation `read_history` and no end. It gives all older data, also the data from before the grant (decision 31). |
| Consumer | A part of SAM that reads capabilities or requests actions: a control UI or an MCP tool. |
| Control UI | A user interface (UI) in SAM that shows capabilities or requests actions. Examples: the Log Analyzer, the lineup status. |
| Sharing popover | The one location in the UI of SAM where the owner controls the Remote Control Program. |

## Overview

```mermaid
flowchart LR
  subgraph machine [Machine of the owner]
    game["Star Citizen game client"]
    subgraph runtime ["Runtime (browser tab or desktop companion)"]
      logConnector["Log file connector"]
      grpcConnector["gRPC connector"]
      localAccess["Local access layer"]
      actionLog["Local action log (desktop companion)"]
      channelClient["Channel client"]
    end
  end

  subgraph sam [SAM]
    relay["Relay (use cases)"]
    mappings["Field mappings by game version"]
    remoteAccess["Remote access layer (grants)"]
    storage["History, raw frames and feed entries"]
    popover["Sharing popover"]
    subgraph consumers [Consumers]
      logAnalyzer["Log Analyzer (control UI)"]
      lineupStatus["Lineup status (control UI)"]
      auecWallet["aUEC Wallet (control UI)"]
      gameTelemetryInspector["Game Telemetry Inspector (control UI)"]
      friendList["Friend list (control UI)"]
      gameMfd["Game MFD (control UI)"]
      mcpTools["MCP tools (AI agents)"]
    end
  end

  game -->|"Game.log"| logConnector
  game <-->|"gRPC on loopback"| grpcConnector
  logConnector & grpcConnector <--> localAccess
  localAccess --> actionLog
  localAccess <--> channelClient
  channelClient -->|"up: frames, feed entries, action results"| relay
  relay -->|"down: action requests"| channelClient
  relay -->|"frames"| mappings
  mappings -->|"values of the states"| relay
  relay <--> remoteAccess
  relay <--> storage
  relay -->|"out: values and action results"| consumers
  consumers -->|"reads and action requests"| relay
  popover -.-> localAccess
  popover -.-> remoteAccess
```

The diagram shows the logical flow. The [Channels](#channels) section tells which transports carry the messages.

## Principles

Each part of the Remote Control Program obeys these rules.

1. **Capabilities decouple the parts.** A connector and a consumer never know each other. They know only the capabilities that they supply or use. The gRPC connector knows none: it uploads frames, and the relay derives its capabilities (decision 47).
2. **All is off by default.** Data leaves the machine, and a runtime applies actions, only after the owner turns it on in the local access layer. A different citizen needs a grant (decision 30).
3. **The local access layer is the upper limit.** SAM cannot change the rules of a local access layer. A grant cannot give access to data that does not leave the machine, or to an action that the runtime refuses.
4. **The access is the intersection of all layers.** See [Effective access](#effective-access). A consumer can limit the access more with its own permission (decision 24).
5. **The remote access layer applies at each delivery and at each read.** A subscription does not keep an access. When a live grant expires or changes, or the owner revokes it, the live data stops within seconds. When the owner revokes a history grant, the next read gives no older data.
6. **The use cases enforce the remote access layer.** The relay is a set of use cases in `application`. Only these use cases touch the tables of the Remote Control Program (decision 45), and only the relay sends messages to the realtime service. Thus a new consumer cannot forget a check.
7. **Actions are named and typed.** An action is an entry in the catalog with a schema for its parameters. A connector never applies free-form input from SAM.
8. **Actions expire.** Each action request has a time to live. A runtime does not apply a request after it.
9. **Each action request goes into the action log**, with its result (see [Action log](#action-log)).
10. **A released capability version does not change.** To change a capability, release a new version. This is the same rule as for the [immutable definitions](../../development/code-conventions.md#immutable-definitions).
11. **One definition for all languages.** The browser runtime and the relay use TypeScript. The desktop companion uses Rust (decision 2). Thus the catalog, the protocol and the rules of the log files have one definition, and both languages use it. Shared test data makes sure that each implementation gives the same result.
12. **The log file connector parses on the machine.** Only its matched entries leave the machine, never a full log file. The gRPC connector does not parse (decision 47).
13. **Each stored value has its context:** the runtime, the connector with its version, the capability version, and the version of the mapping that derived the value.
14. **A connector never depends on a different connector.** Thus each connector works alone, and the owner can turn off each connector without effects on the others.
15. **Connectors upload raw values. Consumers derive.** A connector changes the values only for the access layers, and removes only the data that the owner of SAM classifies as sensitive (for example the IP addresses in a raw line). The ids and the names of the game are not sensitive. Each consumer decides how it uses and shows the values.

## Runtimes

| Runtime | Location | Connectors | Limits |
| - | - | - | - |
| Browser runtime | A SAM tab in the browser | Log file | Runs only in Chromium browsers (the File System Access API), and only while a SAM tab is open. Cannot use the gRPC interface (see [Browser access](./grpc-interface.md#browser-access)). |
| Desktop companion | A Rust program on the machine (Windows and Linux) | Log file, gRPC | The owner must download it. It needs its own login and updates. |

The owner can use more than one runtime at the same time.

### Browser runtime

- It runs on all pages of SAM, not only on the page of a control UI (decision 18).
- One browser has one active browser runtime for each citizen, also with more than one SAM tab: the tabs elect one of them. When the tab of the runtime closes, the next tab takes its state.
- The browser keeps the settings and the log folder for each citizen. Thus a runtime never uploads the entries of a different citizen as the own entries.
- SAM supplies the code of the browser runtime. Thus its local access layer protects against other citizens and against mistakes, but not against a compromised SAM deployment.

The [README of the browser runtime](../../../pnpm-monorepo/apps/app/src/modules/remote-control-program/runtime/README.md) describes its parts.

### Desktop companion

- A separate Rust program in a separate repository (decisions 2 and 32). It connects directly to SAM, thus it works without an open tab.
- Its local access layer protects also against a compromised SAM deployment. For this reason, SAM cannot deliver a changed program (decision 57), and the shared definitions are compiled into the program.
- This protection covers only the switch of the gRPC connector, the rules of the log file connector and the switch of the actions. It does not cover the content of the states (decision 48) and the names of the game actions (decision 71): while the switch of the actions is on, a compromised SAM deployment can request each game action.
- It signs in with OAuth 2.1 as a native client of SAM (decision 35, see [Authentication service](../authentication-service.md)). Only one copy of the program runs for each folder of settings: two copies would use the same refresh token, and its reuse revokes the OAuth grant.
- The owner turns on Game Telemetry in the settings of the game and gives the passphrase to the program (decision 60).
- Its UI controls the local access layer. It shows no data of the game: the control UIs in SAM show the data (decision 6).

### Announcement

When a runtime connects, it announces to the relay its id and its kind, its connectors that can read their interface, the capabilities that they supply, and a summary of its local access layer. The gRPC connector names no capabilities, because the relay derives them (decision 47).

The relay keeps the announcement while the runtime is online (see [Presence](#presence)). The sharing popover and the control UIs use it to tell why the own data is missing.

## Connectors

| Connector | Interface of the game client | Capabilities | Runtimes |
| - | - | - | - |
| Log file | `Game.log` and the old log files | `log_entries` | Browser runtime, desktop companion |
| gRPC | The gRPC interface | `player_status`, `wallet_balance`, `location`, `game_session`, `game_actions` | Desktop companion |

A connector supplies capabilities and applies actions. It does not know the channels, the relay or the consumers.

The gRPC interface is the source of truth for the state of the game client, because `Game.log` does not always show the actual state. Thus the states come from the gRPC connector, and the log file connector supplies only the feed of the log entries.

### The log file connector

The browser runtime and the desktop companion have one implementation each. Both obey the same rules (principle 11):

- The Star Citizen folder has one environment folder for each game environment, for example `LIVE` and `PTU`. The connector reads only the log files of the environment folders, no other file of the game.
- It reads the game environment and the build number from the header of each log file (decision 17).
- It replaces each IP address with a fixed marker when it reads a line (decision 22). Thus an entry has the same key on the machine and in SAM.

### The gRPC connector

- The game client supplies named actions and applies them itself. Thus the actions of the Remote Control Program need no simulated input.
- The connector is a pass-through (decision 47): it uploads the frames without a change, with the time of their arrival, the game environment, the build number and the game version (decision 39).
- It leaves out each frame that is equal to the frame before it, and uploads the others in two lanes (decision 74, see [Data flow](./data-flow.md)). While the game sends only the same frame, it uploads blocks without frames. Thus the relay can tell an unchanged game from a closed game.
- Without a connection to the relay, it keeps the frames of the last minutes in its memory, never on the disk (decision 73).

The [requirements for the gRPC connector](./grpc-interface.md#requirements-for-the-grpc-connector) are in the document of the interface.

## Capabilities

All parts share one catalog of capabilities ([catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts)). An entry has an id, a version, a schema, and its limits and intervals. There are three kinds:

- **State:** a value that changes, for example the health. The latest value is the current state. The relay keeps the history of the values.
- **Feed:** entries that the relay appends, for example the log entries. Each entry has a unique key, with which the relay removes duplicates.
- **Action:** a request from a consumer to the game client, and a result from the runtime.

| Capability | Kind | Connector | Content |
| - | - | - | - |
| `log_entries` | Feed | Log file | The matched lines of the log file |
| `player_status` | State | gRPC | The vitals and the seat of the player, the powered vehicle, the weapons, the tracked contract and the last life event (decision 53) |
| `wallet_balance` | State, high sensitivity | gRPC | The aUEC balance |
| `location` | State, high sensitivity | gRPC | The locations from the system down to the area, the jurisdiction and the armistice zone |
| `game_session` | State | gRPC | The state of the game (main menu, loading or universe), the game mode and the debug info of the game |
| `game_actions` | Action | gRPC | All game actions of the interface (decision 64) |

When more than one runtime supplies the same state, the newest observation applies. A priority of the connectors is planned ([#2296](https://github.com/simonknittel/sam/issues/2296)).

A capability that leaves the catalog keeps its id and its label as a deprecated id. Thus old audit events and revoked grants show it.

### Field mappings of the gRPC frames

The relay derives the values of the states from the frames (decision 48). A mapping decodes the frames and gives the values of the states.

- A mapping is TypeScript code in `packages/domain`, not data in the database. Thus a review and the [shared test data](../../../remote-control-program-fixtures/README.md#grpc-frames) cover it. It uses the code that is generated from the official `.proto` files (decision 68).
- Each mapping has a version, and each derived value records it (principle 13). A released mapping version does not change.
- The registry ([grpcFrameMappings.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/grpcFrameMappings.ts)) selects the mapping with the game version of the frames (decision 49).
- A frame without a mapping, or a frame that does not decode, gives no values of the states. The relay stores it as a raw frame. A metric counts the frames that do not decode: thus the owner of SAM sees when a new build breaks its mapping.
- A value outside of the schema of its capability empties only its part of the state. The other parts stay.
- The game sends the details of a tracked contract and the life events only in one frame. The relay keeps the last ones of each runtime and gives them to the next frames (decisions 66 and 70).

## History

The relay keeps all uploaded data permanently: the history of each state, the raw frames and all feed entries. It never changes or deletes this data.

- The history of the states and the raw frames are in TimescaleDB (decision 7). The feed entries are in normal tables.
- The history has one row for each change of one field (decision 42). A code, a flag or a count gets a row for each change. A measurement gets rows only at a minimum interval.
- The periods tell when a runtime observed the game without a gap. Thus the history can tell an unchanged value from a closed game.
- The raw frames keep all fields that the game sends (decision 52). Only the owner reads the own raw frames. No grant gives them.
- The current state is separate from the history: one entry for each owner, capability, connector and runtime.
- The reads give the stored rows as they are (decision 44). A viewer gets only the rows that the grants give (see [Effective access](#effective-access)).
- The owner cannot withdraw or delete stored data (decision 12). The sharing popover tells the owner this before the first upload.

The history tables are Prisma models, and the migrations make them hypertables. Do not add a table outside of the Prisma schema: `prisma db push` and `prisma migrate dev` compare the database with the schema and can drop the table.

## Channels

A channel is the transport of a capability. For an overview with diagrams, see [Data flow](./data-flow.md).

| Direction | Content |
| - | - |
| Up: runtime to relay | Feed entries, the frames of both lanes, and the action results |
| Down: relay to runtime | Action requests, and the interval of the live lane |
| Out: relay to consumer | New values and new entries within seconds |

- Up and down: each runtime keeps one WebSocket connection open to the relay service (decision 14).
- Out: the relay service sends the messages through Soketi. Each viewer has a private channel of the Remote Control Program. It is separate from the channel of the notifications: an admin who assumes a user gets the notifications of the user, but not the data of the Remote Control Program (decision 4).
- The relay collects the changes for each viewer, and sends a maximum of one message to each viewer in an interval. Thus a lineup with many citizens does not multiply the messages.

### Delivery to the consumers

- **Leases:** a control UI tells the relay which owners and capabilities it watches, with a lease that it renews. The relay sends messages only to the viewers that watch. Thus a grant to "Everyone" does not send a message to each citizen. A consumer with its own permission renews through its own use case, which checks the permission (decision 24).
- **Access:** the relay checks the grants of the viewers for the data that it delivers, with their current roles and event memberships (principle 5). It uses a check again only for some seconds.
- **Changes:** a message with states has only the changed fields. From time to time, the viewer gets the full state, which corrects a lost message.
- **Snapshot:** a control UI first makes its lease, and then reads a snapshot. Thus no value falls between the snapshot and the first delivery. While the realtime delivery works, it repeats this at a long interval, else at a short interval.
- **End of an access:** the snapshot tells the end of the live access, and the control UI removes the values at this time. When the owner creates, changes or revokes a grant, the affected viewers who watch the owner get an event without data, and read again at once.
- **Limit:** a removed role, a member who leaves an event, and a removed permission send no event. The relay stops the new values, but the old values stay on the screen until the next snapshot.
- **Hidden tabs:** a hidden tab ends its leases and sends no requests.

## Relay

- The relay is a set of use cases in `application`. The relay service is the host that keeps the connections of the runtimes and calls these use cases (decision 14). The app and the MCP server call the use cases of the grants directly, and the read use cases through the use cases of the consumers (decision 24).
- The frame blocks of the history lane go into the database: the raw frames, the changes of the fields and the current states. The messages of the live lane go only to the viewers.
- The relay service runs as one instance, because it keeps the state of the last upload of each runtime in its memory. After a restart, a new period starts.
- The relay writes audit events for the grants and the action requests, but not for the uploads: they would make the audit log large. Metrics count the uploads.
- The app calls the relay service through internal endpoints with a short-lived token for one request.

The [README of the relay service](../../../pnpm-monorepo/apps/relay/README.md) describes its modules and its answers.

### Action lifecycle

```mermaid
sequenceDiagram
  participant requester as Requester (control UI or AI agent)
  participant app as App (use case)
  participant relay as Relay service
  participant runtime as Runtime of the owner
  participant game as Game client

  requester->>app: Request the action, with the hold time
  app->>app: Check the Unleash flag, the permission, the grant, the hold time and the presence
  app->>relay: Internal request, which waits for the result
  relay->>relay: Check the Unleash flag and the rate limit, and select the runtime
  relay->>runtime: action_request with its time to live
  runtime->>runtime: Check the time to live and the switch of the actions
  runtime->>game: Apply the action through the connector
  runtime->>relay: action_result
  relay->>app: Result
  app->>app: Store the request and the result in the action log, and write the audit event
  app->>requester: Result
```

The relay sends the request to one runtime: an online runtime with the switch of the actions on, and with the newest presence of them.

A failed check gives a result, not an error. Thus each request gets a row in the action log. The results (the reasons are in [actionRequests.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/actionRequests.ts)):

| Result | Meaning |
| - | - |
| `applied` | The connector applied the action. |
| `refused` | The app, the relay service or the runtime refused the request, for example without a grant or above the rate limit. |
| `unavailable` | No runtime of the owner is online with the switch of the actions on, or the app cannot reach the relay service. |
| `expired` | The time to live ended before the runtime could apply the action, or the relay service got no result in time. |
| `failed` | The connector tried to apply the action, but the game client did not accept it. |

### Protocol

The runtimes and the relay service use one protocol over the WebSocket connection. It is a part of the shared definitions (principle 11). [protocol.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/protocol.ts) defines its versions, its messages and the reasons to close a connection.

- The version of the handshake applies to the full connection. The relay service accepts the versions from a minimum version to the current version (decision 41). An older runtime gets `update_necessary`.
- The relay service acknowledges each upload, except the messages of the live lane. The runtime sends an upload again until it gets the acknowledgement.
- A resend makes no duplicate: each feed entry has a unique key, each frame has a number in its stream, and each action request has a unique id.
- A runtime sends the next block of the history lane only after the acknowledgement of the block before it, because the relay needs the frames in their order.

### Connection and tokens

- A runtime connects with a short-lived connection token, and renews it over the open connection. The relay service closes a connection without a valid token.
- The browser runtime gets the token from the route `POST /api/remote-control-program/connection-token` of the app, with the session of the app. The desktop companion gets it from the route `POST /remote-control-program/connection-token` of the API service, with its OAuth access token. The [shared test data](../../../remote-control-program-fixtures/README.md#connection-token-answers) describes the answer.

  | Status | Meaning |
  | - | - |
  | `400` | The body or the `Authorization` header is not valid. |
  | `401` | No session, or the access token is not valid, its grant is revoked or its user is banned. |
  | `403` | No clearance of the app, no citizen or no `remoteControlProgram;use`, or a banned user of a session. |
  | `409` (session), `503` (access token) | The service has no signing key. For an access token, also while the Remote Control Program is turned off or the keys of the authentication service cannot be read. |

  A proxy in front of SAM can also answer with `403`, for example while it restarts. Thus a runtime ends its connection only after a `403` with the JSON body of SAM. After each other `403`, it tries again.

- Each kind of runtime needs its kind of token: the desktop companion a token from an OAuth grant, and the browser runtime a token from a session.
- The relay service checks the OAuth grant and the ban of the user at the connection and at each renewal. Thus a revocation stops a connection at the latest when its token expires. A ban also closes the open connections.

### Presence

The relay service stores the announcement of each connected runtime in the database with a lease, which the heartbeats of the runtime renew. A runtime without a valid lease is offline. Thus the app can answer an action request at once when no runtime is online, and the sharing popover can show which sign-in of the desktop companion is online.

### Time

- Each value has the time of the observation and the time of the arrival. The relay replaces a time of the observation in the future with the time of the arrival.
- The clock of the machine can be wrong. Each upload of frames has the time of its sending on this clock, and the relay corrects the times of the frames with the difference to its own clock.
- A log entry has the time of its raw line, or of the last line with a timestamp before it.
- SAM does not use the clock of the game (decision 72).
- The live window, the validity periods of the grants and the stale time use the time of the relay. The control UIs correct the clock of the browser with the time of SAM in each snapshot.
- An action request has a relative time to live. Thus a wrong clock on the machine does not change it.

### Limits

The relay service limits the size and the rate of the messages, the runtimes and the uploaded entries of each owner, and the leases of each viewer. A runtime that breaks a limit gets an error, and repeated errors close the connection. The limits that a runtime must know are in `RELAY_LIMITS`, `RUNTIME_LIMITS` and `GRPC_CONNECTOR` of [catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts). The others are in the modules of the relay service.

- The relay service drops a message of the live lane above its limits without an error, because the next message replaces it.
- The action requests have two limits for each requester and owner: the relay service limits the requests to the game, and the app limits the rows of the action log. Thus a requester without a grant cannot fill the action log of an owner.
- The proxy in front of the relay service limits the connections for each address.

## Access layers

### Effective access

A viewer can read the data of a capability of an owner only when all these conditions are true:

1. The Unleash flag of the organization permits the Remote Control Program.
2. The viewer has the permission to use the Remote Control Program (`remoteControlProgram;use`). Admin mode replaces this permission (decision 4).
3. The viewer is the owner, or a grant of the owner gives the data to the viewer (decision 30):
   - live data: a live grant on the capability whose validity period contains the time of the observation (decision 8).
   - older data: a history grant on the capability (decision 31).
4. The local access layer of a runtime of the owner lets the capability leave the machine.

A viewer can request an action of an owner only when the conditions 1 and 2 are true, and:

3. The viewer is the owner, or a valid grant for actions of the owner names the viewer and the game action (decision 67). Admin mode does not replace the grant.
4. A runtime of the owner is online, and its switch of the actions is on.

The use cases of the Remote Control Program check these conditions, and each read filters the rows in its query. The permission of a consumer is not a condition here: the consumer checks it (decision 24). The read use case `listOwnersOfViewer` describes the access of a viewer. It does not replace the check of the reads (decision 45).

### Local access layer

- Each runtime has one local access layer. It keeps its rules on the machine. The relay never writes them.
- The rule of a state or a feed is "off" or "on". The rule of the log entries also has a filter: the types that the owner shares. The filter exists only here, a grant always covers a full capability (decision 10).
- The gRPC connector has one switch, which uploads all frames with all fields or none (decision 47).
- The actions have one switch for all game actions and all requesters (decision 63). The browser runtime applies no actions.
- A feed entry leaves the machine automatically only when a running runtime reads it live. Older entries leave only on an explicit request of the owner with a confirmation (decision 27).
- The owner starts and stops a runtime only where it runs (decision 23).

### Remote access layer

The three kinds of grants (the model `ShareGrant`):

| | Live grant | History grant | Grant for actions |
| - | - | - | - |
| Gives | The live data of its validity period (decision 8) | All older data, also from before the grant (decision 31) | The named game actions (decision 67) |
| Operation | `read` | `read_history` | `request` |
| Validity | A start time and an optional end time | None: it is valid until the owner revokes it | A start time and an optional end time |
| Grantees | Citizen, role, everyone, event participants | Citizen, role, everyone | Citizen, role, everyone, event participants |

The owner can change and revoke a grant at all times. A grant never changes its kind.

| Grantee kind | Who |
| - | - |
| Citizen | One citizen. |
| Role | All citizens with at least one of the selected roles, at the time of each access. |
| Everyone | All citizens who can use the Remote Control Program. |
| Event participants | The active participants, the managers and the organizer of one event, at the time of each access (decision 16). The permission `event;manage` does not make a citizen a member. A history grant cannot have this kind, because it would give all older data to each later member. |

- A grant can have exceptions: citizens who get no access from this grant. A different grant can still give them access. SAM does not tell the citizen about an exception.
- A grant whose roles or event were deleted, and a grant with an unknown operation or an unknown game action, give no access.
- The owner needs no grant for the own data and the own actions. The local access layer also applies to the own actions.
- A citizen without a grant can send an access request (planned, [#2288](https://github.com/simonknittel/sam/issues/2288)).

## Sharing popover

The sharing popover is an item of the top bar, and on a mobile device of the flyout of the action bar. It explains the Remote Control Program, and shows the grants, the settings of the browser runtime, the sign-ins of the desktop companion and the action log. The owner changes the settings of the desktop companion only in the desktop companion (decision 23).

- The item has a mark while the browser runtime needs a click, for example to give the file access again. Else it shows a green dot while a runtime of the owner is connected.
- A control UI never has its own UI for access. When it needs an access, it opens the sharing popover at the related tab.

## Action log

- The action log has one row for each action request with its result, also for a request that was refused or that reached no runtime (decision 19). The use case writes the row once, when the request completes, and never changes it (decision 65). It also writes one audit event.
- The owner reads all requests to the own runtimes. A different citizen reads only the own requests to this owner.
- The desktop companion also writes a local file. This file is the record of the machine, also when the SAM deployment is compromised.

## Consumers

### Control UIs

- A control UI uses a consumer client of the app, which combines the browser runtime in the same browser and the relay. A control UI does not know where a value comes from. Exception: the Log Analyzer shows for each entry whether SAM has it or only this browser.
- The own data of the browser runtime in the same browser needs no upload. The data of the desktop companion reaches the browser only through the relay.
- A control UI shows the age of each value, and marks a value as stale after the stale time of its capability.
- A control UI tells why the own data is missing. For the data of a different owner, it can tell only which grants give data to the viewer, because a viewer cannot read the announcements of other owners.
- In the main menu and while the game loads, the last values of the universe are not stale yet. Thus the lineup status, the friend list and the Game MFD do not show them then.

The Log Analyzer is the only control UI with a permission of its own. The others show for each viewer who can use the Remote Control Program, and the grants decide whose data the viewer sees.

### Log Analyzer

The control UI of the feed `log_entries`. It needs `logAnalyzer;read` and `remoteControlProgram;use`, also for the own log (decision 24).

- The relay checks each uploaded line against its pattern again. The connector and the relay share the patterns, and the [code conventions](../../development/code-conventions.md#patterns-of-the-log-analyzer) apply to them.
- The hash for duplicates uses the oldest type of a pattern chain. Thus two runtimes with different pattern versions do not store the same line twice.
- The Live-Status uses only the own entries of the live window.

### Lineup status

The lineup status (`/app/events/[id]/lineup`) shows the current status of the citizens in the lineup of an event, from `player_status`, `location` and `game_session`. Each state needs its own grant.

- Each position has an option that turns the status off for all viewers.
- The worst effect of the values gives the color of an icon. The limits are in [liveStatus.ts](../../../pnpm-monorepo/apps/app/src/modules/remote-control-program/utils/liveStatus.ts), and the other control UIs use them too.
- The viewer cannot tell "not shared" from "no data".
- A suggestion to share the own status is planned ([#2289](https://github.com/simonknittel/sam/issues/2289)).

### aUEC Wallet

The aUEC Wallet (`/app/auec-wallet`) shows the history of the state `wallet_balance` of one owner, and the entries of `log_entries` that concern aUEC.

- It derives all values from the raw rows, for example the revenue and the expenses (decision 44).
- It reads on demand, and has no realtime delivery.
- The log entries need a grant on `log_entries`, but not `logAnalyzer;read`.
- The releases of the LIVE patches are not data of the Remote Control Program. Only the MCP tools of the group "Patches" change them. The sources are the [RSI status page](https://status.robertsspaceindustries.com/issues/index.json) for the time of a release (a soft launch can be missing there), and the official patch notes for the name and a wipe ("LTP Preserved": no wipe).

### Game Telemetry Inspector

The Game Telemetry Inspector (`/app/game-telemetry-inspector`) shows all states of one citizen as they arrive, the history of each value, and the action log. It lets the viewer request each game action that the grants give. It is for the inspection of the data, not a dashboard.

- It shows each field with its path and knows no field. The descriptions of the fields are the comments of the official `.proto` files.
- For the own citizen, it also shows the newest raw frame with all fields that the game sends, also the fields that no state contains.

### Friend list

The friend list of the top bar shows the viewer and the citizens who share their live data with the viewer, grouped by their shard, and what they do now.

- It is on each page. Thus it reads only a list at an interval, and watches the states only while its popover is open.
- A grant on the balance alone does not list an owner.
- It does not group the players of one ship, because no field of the game identifies the vehicle.

### Game MFD

The Game MFD (`/app/game-mfd`) shows the live data of the own game on dashboards that the user builds, and requests the game actions. Its group widgets also show the live data of other citizens and request their actions (decision 76). See [Game MFD](../game-mfd.md).

### AI agents

Issue [#2293](https://github.com/simonknittel/sam/issues/2293) adds the MCP tools of the Remote Control Program (see [MCP Server](../mcp-server.md)).

- An agent acts as its citizen (decision 9). The action log records that an AI agent sent a request.
- Data from the game can contain text of other players. This text goes into the model of the client. Thus a different person can try to inject instructions into an agent. This is one more reason why the actions are off by default and need a grant.

## Switches

| Level | Who | What | How |
| - | - | - | - |
| Organization | Admins | The full Remote Control Program | The Unleash flag `DisableRemoteControlProgram`. The relay closes the connections of the runtimes, the consumers read no data, and the desktop companion gets no OAuth tokens. |
| Organization | Admins | Who can use the Remote Control Program | The permission `remoteControlProgram;use` (decision 24) |
| Organization | Admins | Who sees the download of the desktop companion | The Unleash flag `EnableDesktopCompanionDownload` (decision 59) |
| Consumer | Admins | Who can use a consumer | The permission of the consumer, if it has one |
| Owner in SAM | Owner | Who can read the data and who can request an action | The grants |
| Owner on the machine | Owner | What leaves the machine, and whether the runtime applies actions | The local access layer |
| Code | Developers | Which states the relay derives for a game version | The registry of the mappings: an entry "none" stops the states from its start version (decision 50) |

## Location in the repository

The paths are relative to `pnpm-monorepo/`. Update this table and [Code structure](../code-structure.md) when a location changes.

| Location | Content |
| - | - |
| `packages/domain/src/remoteControlProgram/` | The catalog, the values of the states, the protocol, the rules of the grants and of the log files, and the mappings of the gRPC frames |
| `packages/domain/src/logAnalyzer/` | The patterns of the log file |
| `packages/domain/game-telemetry-proto/` | The official `.proto` files of the game with their licence (decision 68) |
| `packages/application/src/remoteControlProgram/` | The use cases of the relay (decision 45) |
| `packages/application/src/<consumer>/` | The use cases of a consumer, for example `logAnalyzer` |
| `packages/remote-control-program-runtime` | The core of the browser runtime |
| `apps/app/src/modules/remote-control-program/` | The parts of the browser runtime that need the browser or the app, the consumer clients and the sharing popover |
| `apps/app/src/modules/<consumer>/` | The page of a consumer. The lineup status is in `events/components/LineupLiveStatus/`. |
| `apps/relay` | The relay service |
| `../remote-control-program-definitions/`, `../remote-control-program-fixtures/` | The export of the shared definitions and the shared test data (decision 32) |

## Operations and tests

- The relay service sends metrics and traces (decision 28). A sampler records only a part of the frequent traces. It does not apply to the errors.
- A fake gRPC server replays recorded frames. Thus the tests of the gRPC connector need no game.
- The Playwright stack contains the relay service, Soketi and TimescaleDB.

## Risks

- Cloud Imperium Games (CIG) can change or remove the gRPC interface with each build. A new build uses the newest mapping (decision 49). When the build changes the meaning of a field, the relay derives wrong values, and no metric shows it. An entry "none" in the registry stops the states of such a build.
- All fields of the frames leave the machine and stay in SAM permanently, also the fields whose meaning is unknown (decision 47). A compromised SAM deployment can derive any value from them (decision 48).
- While the actions of the game are on, each program with the passphrase can trigger each game action, also `v_self_destruct`. The Remote Control Program cannot prevent this.
- The history keeps personal data permanently, for example the location. The owner cannot delete it (decision 12). A request for deletion under data protection law (for example Article 17 of the GDPR) is a manual task.
- The history can become large: approximately 12,000 rows and 1.3 MB of raw frames for each hour of a game, before the compression of TimescaleDB.
- While the relay service is not available, no runtime can upload data, and no action can reach a runtime.

## Decisions

The decisions and their reasons. The code and the desktop companion refer to the numbers, thus the numbers do not change. A removed decision leaves a gap.

- **1. Name.** The code uses the name "Remote Control Program", for example `remoteControlProgram` and `remote_control_program`.
- **2. Rust for the desktop companion.** It uses little memory and processor time while the game runs, has a mature native gRPC client, and builds one executable file for each operating system.
- **3. Windows and Linux for the desktop companion.** The Linux program is experimental, because nobody in the project can test it. The UI of SAM names and offers only the Windows program.
- **4. Admin mode does not bypass the grants.** The data is personal, and admin mode is a concept of SAM, not of the owner. Admin mode replaces only the permissions of SAM. An admin in admin mode has the access of a grant to "Everyone". A grant to a role or a citizen needs the role or the citizen. An admin who assumes a user gets no access.
- **5. Shared definitions for Rust.** Zod is the source of the catalog and of the protocol, and an export gives them to the desktop companion as JSON (see the [shared definitions](../../../remote-control-program-definitions/README.md)). The Rust types are hand-written, and the shared test data tests them. Rust uses a regular expression engine with lookahead (`fancy-regex`), because many patterns need it. The two engines differ in details, for example in `\d` and `.`: the shared test data finds such differences.
- **6. The desktop companion only uploads.** It shows no data of the game. The control UIs in SAM show it.
- **7. TimescaleDB for the history of the states.** The history is time-stamped rows that the relay only appends, and the queries select time ranges. TimescaleDB splits such tables by time and compresses them. The other tables of SAM are small, and stay normal tables.
- **8. Validity period of a live grant.** A valid live grant gives the live data of its validity period. Its start can be in the past, but not before the live window, because the older data belongs to the history grants (decision 30).
- **9. AI agents.** An AI agent acts as the citizen who connected it. No layer has a separate setting for AI agents.
- **10. No finer grants for feeds.** A grant always covers a full capability. Exception: a grant for actions (decision 67). When a finer split becomes necessary, the catalog splits the capability.
- **11. Identity in the game.** The connector reports the in-game handle, and the consumers show a note when it is different from the handle in SAM (planned, [#2301](https://github.com/simonknittel/sam/issues/2301)). The Remote Control Program does not block the data.
- **12. No deletion and no withdrawal of the history.** The owner decides with the history grants who reads the older data (decision 31).
- **13. One database.** SAM has one PostgreSQL database with the extension TimescaleDB, and one Prisma data source (see [Set up a PostgreSQL database](../../development/setup-test-and-production.md#1-set-up-a-postgresql-database)).
- **14. Realtime transport.** Up and down: one WebSocket connection of each runtime to a relay service outside of the Next.js app, because the app has no WebSocket server, and an HTTPS request for each update would cost much. Out: Soketi with one private channel for each viewer, because the relay can then check the grants for each message. With one channel for each owner, Soketi would check the access only at the subscription.
- **15. The relay service and the collab server are separate services.** They have different protocols and a different load, and a failure or a release of one does not stop the other. They share code through packages.
- **16. The grantee kind "Event participants" includes the managers and the organizer of the event.** They lead the lineup and need its status most, but they are not always participants.
- **17. Each connector finds the game build itself** (principle 14). The log file connector reads the game environment and the build number from the header of each log file. The gRPC interface does not give them: its connector reads them from the environment folder of the running game (decision 39). Only the name of the folder leaves the machine, because its path can contain the name of the user. An unknown value is empty.
- **18. The browser runtime runs on all SAM pages.** Thus the sharing continues when the owner opens a different page.
- **19. The action log is in the database.** Thus it also contains the requests that never reached a runtime.
- **20. The desktop companion is a portable program.** It needs no installation, and does the autostart and the updates itself. Add an installer only when a need appears.
- **21. Consumers derive, connectors upload raw values** (principle 15). Thus the connectors stay small, and the Rust connector needs no second implementation of a derivation. A derivation that more than one consumer needs goes into `domain`.
- **22. No IP addresses leave the machine.** The log file connector replaces each IP address in a raw line with a fixed marker. The relay refuses a line that contains an IP address.
- **23. SAM does not control the runtimes.** SAM does not start, stop or configure a runtime, and has no emergency stop. The owner does this where the runtime runs. From SAM, the owner can revoke a grant and end a session.
- **24. Permissions.** One permission for the use of the Remote Control Program: `remoteControlProgram;use`. Each consumer can have its own permission for what it shows. Only such a consumer gets its own use cases, which check the permission, also at each renewal of a lease, and then call the use cases of the Remote Control Program. The Remote Control Program does not know the consumers: thus a new consumer does not change it (principle 1).
- **25. No code signing certificate for Windows.** Windows shows a warning at the first start. SAM and the desktop companion do not tell the users how to get past it, because such instructions are a typical method of malware. The [README of the desktop companion](https://github.com/simonknittel/sam-desktop-companion#check-the-download) tells how to check the download.
- **27. Only live feed entries leave the machine automatically.** Nobody can delete shared entries (decision 12), thus the owner decides on each older entry.
- **28. Telemetry of the relay service.** OpenTelemetry metrics and traces. The logs go to the output of the container. The alerts are in Grafana, outside of this repository.
- **29. Environments of the relay service.** Production and the local stacks (Docker Compose and Playwright).
- **30. Two kinds of grants, by the age of the data.** The time of the observation decides which grants apply. Live grants give only the live data, and history grants give only the older data. The owner decides separately who reads the own data, also after the upload.
- **31. The live window and the history grants.** The live window is one value for all capabilities, and the owner cannot change it. Without a history grant, only the owner reads the older data. A history grant has no validity period, and gives all older data at once.
- **32. A separate repository for the desktop companion.** Rust has its own tools and releases. SAM is the source of the shared definitions and of the shared test data. The repository of the desktop companion copies them from the latest release tag of SAM, because production runs these definitions. Thus a change on both sides goes into SAM first, and into the desktop companion after the release of SAM.
- **33. GPUI for the UI of the desktop companion.** The repository contains only Rust, and the program uses little memory next to the game. The API of GPUI changes often, thus the project pins exact versions. A Windows build needs Windows.
- **34. The own entry keys through the protocol.** A runtime needs the keys of the own feed entries to count the older entries. The desktop companion has no session of the app, thus the protocol gives them.
- **35. Only the desktop companion gets the resource of the Remote Control Program.** Thus a different OAuth client cannot act as a runtime. The authentication service knows the desktop companion as a fixed client. The program gets the addresses of the authentication service and of the API service from the SAM address. Admin mode is always off for the desktop companion.
- **36. The refresh token of the desktop companion is in the credential store of the operating system.** Without a credential store, the program keeps the token only in memory.
- **37. A URL scheme opens the desktop companion.** Each website can open such a link, thus it only shows the window, and never carries data or a command (decision 23).
- **38. Reproducible builds of the desktop companion.** Each person can build a byte-for-byte identical program from the code. Without a code signing certificate (decision 25), this is the only way to trust the published program.
- **39. The gRPC connector finds the game from the newest `Game.log`.** The desktop companion does not detect the process of the game. The game writes `Game.log` while it runs, thus the environment folder with the newest file belongs to the running game. The connector reads only the time of the file (principle 14). Thus the owner can play LIVE and the PTU with the same port.
- **40. A state contains only the fields whose meaning is known.** The owner must know what a grantee reads, and nobody can approve a field whose meaning is unknown. The other fields stay in the raw frames (decision 52), and a new version of a capability can add them.
- **41. The relay service accepts the protocol versions of the supported releases of the desktop companion.** The owner installs an update only after a confirmation, thus a release of SAM must not stop a published program. The minimum version goes up only on purpose.
- **42. One history table for all states, with one row for each change of a field.** Most fields change seldom, thus this has every change and needs less space than full rows at an interval. A new field needs no new column.
- **43. A new version of a capability keeps the switch of the local access layer.** The owner turns on a capability, not a version.
- **44. The Remote Control Program gives raw data.** The reads select rows, but do not aggregate or derive data. Thus the grants apply to each row. The consumer aggregates and derives.
- **45. Only the module of the Remote Control Program touches its tables.** Thus no consumer reads the data around the grants (principle 6). A test refuses a Prisma call on these models in a different module.
- **46. A read describes the game environments of the history.** Without it, a consumer must read the full history to find them. It gives only the game environments of the rows that the viewer can read.
- **47. The gRPC connector is a pass-through.** It uploads the frames without a change, and contains no definitions of the messages. Thus SAM can support a new build without a release of the desktop companion. The owner accepts that all fields leave the machine, also the sensitive ones and the ones whose meaning is unknown.
- **48. SAM decides the content of the states.** For the gRPC connector, the desktop companion decides only "on" or "off". The owner accepts that a compromised SAM deployment can derive each value from the frames.
- **49. Versioned field mappings with inheritance by game version.** A build uses the newest mapping whose start version is not higher than its game version, independent of the game environment. Thus a new build works before anybody can record it. The sources of a mapping are the official schema (decision 68) and our own recordings, never community definitions.
- **50. No block of untested versions.** A build without a mapping of its own uses the newest mapping. An entry "none" in the registry is the kill switch for a build that breaks the mapping.
- **51. A frame without a game version leaves the machine.** The relay stores it as a raw frame and derives no states.
- **52. The relay stores all raw frames permanently.** They are the original data: they keep the fields that no state contains, and a fix of a mapping can derive the history again from them ([#2300](https://github.com/simonknittel/sam/issues/2300)).
- **53. One state for the player and the ship.** The lineup status shows both from one value, and the owner shares one state for them. The wallet balance, the location and the game session are separate states, because the owner shares them separately.
- **56. The relay makes the values of the capabilities.** No runtime uploads a value or a version of a state. Thus all new values have the current capability version. The consumers decide how they treat the stored values of older versions.
- **57. A signed release manifest for each release of the desktop companion.** Only the release process has the private key, not the SAM deployment. The program installs only a file that the manifest names, and never an older version. The details are in [Updates](https://github.com/simonknittel/sam-desktop-companion/blob/main/docs/updates.md) of the desktop companion.
- **58. The desktop companion looks for updates on GitHub, not in SAM** (decision 57), also while it runs, because the program can run in the tray for days.
- **59. Soft launch of the download in SAM.** An Unleash flag shows the download of the desktop companion only to selected citizens, who test the first releases. The official launch removes the flag ([#2307](https://github.com/simonknittel/sam/issues/2307)).
- **60. The owner turns on Game Telemetry in the game.** The desktop companion does not change the files of the game.
- **61. One grant shares a full state.** Thus the data that an owner wants to share separately is in separate states (decision 53).
- **62. A synchronous endpoint for the action requests.** The request of the app to the relay service waits for the result of the runtime. Thus the use case writes the action log once, with the final result, and an MCP client gets the result without a subscription.
- **63. One switch for the actions in the desktop companion.** It is easy to understand, and the owner decides with the grants who can request which action. The program does not ask for each request.
- **64. All game actions.** The capability contains all game actions of the interface, also the self-destruct. The risk: a citizen with a grant for actions can destroy the ship of the owner. Thus the switch is off by default, a grant names its actions, and the action log records each request.
- **65. A late action result does not change the action log.** The requester got its answer already, and the rows never change. Thus an action that the game applied after the end of the wait stays `expired`.
- **66. The relay keeps the details of the tracked contract in its memory.** The game sends them once for each revision of the contract. After a restart of the relay service or a gap in the frames, the contract stays empty until the game sends the details again. The database cannot give them: after a gap, they could belong to a different contract.
- **67. Grants for actions name the actions.** Thus the owner can give a citizen harmless actions, for example the lights, without the self-destruct.
- **68. The official `.proto` files are a reference in the repository.** The names, the meanings and the units come from CIG, not from a guess. SAM generates its code from [unchanged copies](../../../pnpm-monorepo/packages/domain/game-telemetry-proto/README.md) of the files, and the type check shows which parts of a mapping a new schema changes. The owner decided that the licence permits the copies, the generated code and this use, because each user decides with the own grants who gets the data.
- **69. The states follow the official schema.** A state gives null for a value that the game does not give, not 0.
- **70. The relay keeps the last life event.** The game sends a spawn, a death, a respawn and a downing only as an event in one frame. A frame without the player (for example in the main menu) clears the event, because the game gives no spawn event when the player joins a server. The game has no event of a revive, thus a revived player stays "downed" until the next life event.
- **71. The list of the game actions is data of SAM.** The desktop companion passes each name to the game, and the game refuses an unknown name. Thus a new action needs only a release of SAM.
- **72. SAM does not use the clock of the game.** Its difference from the clock of the machine changes, and it is absent or wrong in the main menu and while the game loads (see [The time of a frame](./grpc-interface.md#the-time-of-a-frame)).
- **73. The upload of the frames follows the changes, not a fixed interval.** A fixed interval misses the values that the game sends only in one frame. The buffer for a lost connection is only in the memory, because the frames contain all data of the game.
- **74. A live lane next to the history lane.** The live data needs a short delay, and the history needs each frame. One lane for both makes one of them worse. The live lane runs only while a viewer watches, and the database gets few large blocks. There is no direct connection between the desktop companion and a browser: the delay through the relay service is sufficient, and the Game MFD must run on all devices.
- **75. A tracked contract without a title stays a contract.** The official schema does not tell that the title can be empty. Its value is then null.
- **76. The group widgets of the Game MFD watch only the shown citizens.** Each watched owner who plays causes traffic to the viewer and an upload of the live lane. Thus the list of the candidates comes from the stored states at an interval, and only the open page of a dashboard watches.
