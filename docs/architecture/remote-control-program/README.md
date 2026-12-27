# Remote Control Program

> [!NOTE]
> This document describes the architecture of the Remote Control Program. The open work is in the [issues with the label `RCP`](https://github.com/simonknittel/sam/issues?q=is%3Aissue%20state%3Aopen%20label%3ARCP). When a plan or the code changes a decision, update this document.

The Remote Control Program connects the Star Citizen game client on the machine of a user with SAM. It moves the state of the game client (for example the health, the location or the log entries) to SAM. It moves actions from SAM to the game client, for example "open the doors of my ship". The user decides what leaves the machine, who in SAM can read it, and which actions the game client applies.

The control UIs are the [Log Analyzer](#log-analyzer), the [lineup status](#lineup-status), the [aUEC Wallet](#auec-wallet), the [Game Telemetry Inspector](#game-telemetry-inspector), the [friend list](#friend-list) and the [Game MFD](#game-mfd).

Documents in this folder:

| Document | Content |
| - | - |
| This document | The architecture: the terms, the principles, the parts and the decisions. |
| [Data flow](./data-flow.md) | An overview with diagrams: what happens where, from the game client to the screen of a viewer. |
| [The gRPC interface of the game client](./grpc-interface.md) | All that we know about the gRPC server of the game client: the setup, the transport, the calls, the messages, the actions and the test results. |

## Goals

- One structure for all interfaces to the game client: the log files, the gRPC interface and each new interface.
- Independent parts. A new connector, a new capability or a new control UI does not change the other parts.
- One Unleash flag turns off the full Remote Control Program (see [Switches](#switches)).
- The user decides at two levels: what leaves the machine, and who in SAM can read it or request actions.
- The owner decides separately who reads the live data and who reads the older data (decision 30). By default, only the owner reads the older data (decision 31).
- The access to the live data can have a time limit.
- SAM keeps the uploaded data permanently, so that control UIs can show the history and statistics (see [History](#history)).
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
| Frame block | Some frames of one runtime in the order of their arrival, compressed together (`grpcFrameBlock.ts`). |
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

1. **Capabilities decouple the parts.** A connector knows only the capabilities that it supplies. The gRPC connector knows none: it uploads frames, and the relay derives its capabilities (decision 47). A consumer knows only the capabilities that it uses. A connector and a consumer never know each other.
2. **All is off by default.** Data leaves the machine only after the owner turns it on in the local access layer: a capability of the log file connector, or the switch of the gRPC connector. A runtime applies actions only after the owner turns on the switch of the actions. A different citizen reads the live data of a capability only with a live grant, and its older data only with a history grant (decision 30).
3. **The local access layer is the upper limit.** SAM cannot change the rules of a local access layer. A grant cannot give access to data that does not leave the machine, or to an action that the runtime refuses.
4. **The access is the intersection of all layers.** See [Effective access](#effective-access). A consumer can limit the access more with its own permission (decision 24).
5. **The remote access layer applies at each delivery and at each read.** A subscription does not keep an access. Each delivery and each read applies the grants again, with the current live window. When a live grant expires or the owner revokes it, the live data stops within seconds. When the owner revokes a history grant, the next read gives no older data. A change of a grant applies in the same way.
6. **The use cases enforce the remote access layer.** The relay is a set of use cases in `application`, like the permission checks (see [Code structure](../code-structure.md#the-layers)). Only these use cases touch the tables of the Remote Control Program (decision 45). Thus a new consumer cannot forget a check. Only the relay sends messages to the realtime service. A runtime never publishes to it directly.
7. **Actions are named and typed.** An action is an entry in the catalog with a schema for its parameters. A connector never applies free-form input from SAM. A game action that the catalog does not contain cannot be requested.
8. **Actions expire.** Each action request has a time to live. A runtime does not apply a request after its time to live (result `expired`). When no runtime of the owner can apply a request, the relay answers immediately (result `unavailable`).
9. **Each action request goes into the action log.** The relay stores each action request with its result in the database and writes an audit event (see [Action log](#action-log)).
10. **A released capability version does not change.** To change a capability, release a new version. This is the same rule as for the audit event types and the patterns of the Log Analyzer (see [Immutable definitions](../../development/code-conventions.md#immutable-definitions)).
11. **One definition for all languages.** The browser runtime and the relay use TypeScript. The desktop companion uses Rust (decision 2). Thus a connector can have two implementations, for example the log file connector. The catalog, the patterns of the log file, the rule of the header of the log files and the rule of the game version (decision 17), the rule for the IP addresses (decision 22) and the protocol of the relay service (see [Protocol](#protocol)) have one definition, and both languages use it. Shared test data (for example log lines and gRPC messages with the expected results) makes sure that each implementation gives the same result.
12. **The log file connector parses on the machine.** Only its matched entries leave the machine, never a full log file. The gRPC connector does not parse: it uploads the frames without a change, and the relay decodes them (decision 47).
13. **Each stored value has its context:** the runtime, the connector with its version, the capability version, and the version of the mapping that derived the value from the frames (see [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames)).
14. **A connector never depends on a different connector.** Each connector supplies only what it knows itself. Thus each connector works alone, and the owner can turn off each connector without effects on the data of the other connectors.
15. **Connectors upload raw values. Consumers derive.** A connector uploads the values as the interface gives them, as close to the original as possible. It changes them only for the access layers (for example a lower rate), and it removes only the data that the owner of SAM classifies as sensitive (for example the IP addresses in a raw line). The gRPC connector uploads the frames with all fields (decision 47), and the mapping gives a state only the fields of the capability (decision 40). The ids and the names of the game are not sensitive: for example, the names keep the entity ids of the game. Each consumer decides how it uses and shows the values (for example, the Live-Status of the Log Analyzer derives its values), and how it treats the values of older capability versions and of different game environments (decision 56).

## Runtimes

| Runtime | Location | Connectors | Limits |
| - | - | - | - |
| Browser runtime | A SAM tab in the browser | Log file | Runs only in Chromium browsers (the File System Access API), and only while a SAM tab is open. A tab in the background continues to work. Cannot use the gRPC interface (see [Browser access](./grpc-interface.md#browser-access)). After a restart of the browser, the owner must give the file access again with a click. |
| Desktop companion | A Rust program on the machine (Windows and Linux) | Log file, gRPC | The owner must download it (a portable program, see decision 20). It needs its own login and updates. |

### Browser runtime

- The browser runtime runs on all pages of SAM, not only on the page of a control UI (decision 18).
- One browser has one active browser runtime for each citizen, also with more than one SAM tab. The tabs of the citizen elect one runtime with the Web Locks API. The other tabs are only consumers.
- When the tab of the runtime closes, the next SAM tab of the same citizen takes the state of the runtime: it starts a new runtime when the runtime ran, and stays stopped when the owner stopped it. After a crash of the tab, the next SAM tab obeys the autostart. A new runtime uploads only the entries from its own start (see [Local access layer](#local-access-layer)). The entries of the time between the two runtimes stay on the machine.
- The browser keeps the state of the browser runtime for each citizen: the settings and the handle of the log folder. A citizen who logs in after a different citizen in the same browser does not get this state. Thus a runtime never uploads the entries of a different citizen as the own entries. A logout stops the runtime of the citizen in all tabs, and the next runtime of the citizen obeys the autostart.
- The settings of the browser runtime are in the sharing popover (see [Sharing popover](#sharing-popover)): the autostart, the log folder and the local access layer.
- The owner selects the Star Citizen folder, the folder of the launcher or one environment folder (see [The log file connector](#the-log-file-connector)). A browser cannot read the parent folders of the selected folder. Thus a different folder (for example `logbackups`) gives no log files, and the sharing popover and the Log Analyzer tell the owner to select the Star Citizen folder or an environment folder.
- With the autostart, the browser runtime starts on each SAM page. When the browser needs a click to give the file access again, the sharing popover tells it (see [Sharing popover](#sharing-popover)).
- SAM supplies the code of the browser runtime. Thus its local access layer protects against other citizens and against mistakes, but not against a compromised SAM deployment.

### Desktop companion

- A separate Rust program in a separate repository (decisions 2 and 32). Its UI uses GPUI (decision 33). Its local access layer protects also against a compromised SAM deployment, because SAM cannot change the code or the rules on the machine. This is true only when SAM cannot deliver a changed program or changed rules:
  - Each update has a signature with a key that only the release process holds, not the SAM deployment (decision 57). The desktop companion verifies the signature before it installs an update. This signature is separate from a code signing certificate of Windows (decision 25).
  - The shared definitions (for example the patterns of the log file and the IP rule) are compiled into the program (decision 5). SAM cannot change them at runtime.
- This protection covers only the switch of the gRPC connector, the rules of the log file connector and the switch of the actions. It does not cover the content of the states: SAM decides what the relay derives from the frames, and the owner accepts this risk (decision 48). It also does not cover the names of the game actions: the desktop companion has no list of them (decision 71). Thus, while the switch of the actions is on, a compromised SAM deployment can request each game action that the game accepts.
- Only one copy of the program runs for each folder of settings (a lock). Two copies would use the same refresh token, and the reuse of a refresh token revokes the OAuth grant (see [OAuth design](../mcp-server.md#oauth-design)).
- It connects directly to SAM, not through a browser tab. Thus it works without an open tab.
- It signs in with OAuth 2.1 as a native client of the authorization server of SAM (see [OAuth design](../mcp-server.md#oauth-design)): the authorization code grant with PKCE and a loopback redirect. The Remote Control Program is a resource of its own (see [Resources](../mcp-server.md#resources) and decision 35). With its access token, the desktop companion gets the connection tokens (see [Connection and tokens](#connection-and-tokens)). The refresh token is in the credential store of the operating system (decision 36).
- It contains the log file connector next to the gRPC connector. The log file connector supplies `log_entries`, and uploads them only when the local access layer permits it. The gRPC connector uploads the frames only while its switch is on (see [Local access layer](#local-access-layer)).
- The owner selects the Star Citizen folder once, in the onboarding after the sign-in. Each folder inside it is also correct: the program finds the Star Citizen folder (see [The log file connector](#the-log-file-connector)).
- The owner turns on Game Telemetry in the settings of the game and gives the passphrase to the program (decision 60). The program reads only the port of the gRPC interface from the `USER.cfg` of the environment folder, and does not change the file.
- It looks for a new release, and installs it only after the owner confirms it, never automatically (decisions 20, 57 and 58). [Updates](https://github.com/simonknittel/sam-desktop-companion/blob/main/docs/updates.md) of the desktop companion tells the times of the checks, the release files, the checks of the release manifest and the installation.
- Its UI controls the local access layer, also the switch of the actions (decision 63). It shows no data of the game: the control UIs in SAM show the data.

### Announcement

The owner can use more than one runtime at the same time. Each runtime has an id. When a runtime connects, it announces to the relay:

- its id and its kind,
- its connectors that can read their interface, and the capabilities and versions that they can supply,
- a summary of its local access layer: the rule of each announced capability (`capability_rules`), the switch of each connector that announces no capabilities (`connector_rules`), and the switch of each action capability (`action_rules`).

The gRPC connector names no capabilities in the announcement. Its capabilities are the capabilities of the gRPC connector in the catalog, because the relay derives them (decision 47). The relay accepts a frame block of the history lane while the announcement has the gRPC connector or its switch in `connector_rules` is on: the desktop companion sends the frames of its buffer also after the end of the game. A message of the live lane needs the announced gRPC connector.

A log file connector whose folder cannot be read or has no environment folder is not in the announcement. When the connector can read the folder again, the runtime announces it again.

The relay keeps the announcement while the runtime is online (see [Presence](#presence)). The sharing popover and the control UIs use it to tell why the own data is missing (see [Control UIs](#control-uis)). A stored announcement that the current protocol does not accept (for example of an offline runtime of an older release) reads as no announcement. The next connection of the runtime stores a new announcement.

## Connectors

| Connector | Interface of the game client | Capabilities (examples) | Runtimes |
| - | - | - | - |
| Log file | `Game.log` and the old log files | `log_entries` | Browser runtime, desktop companion |
| gRPC | The gRPC interface | `player_status`, `wallet_balance`, `location`, `game_session`, `game_actions` | Desktop companion |

- A connector supplies capabilities and applies actions. It does not know the channels, the relay or the consumers.
- A connector reads its interface at its own rate, for example the log file each 10 seconds. This rate is internal. It is not the rate of a channel.

### The log file connector

The browser runtime and the desktop companion have one implementation each, in TypeScript and in Rust. Both implementations obey the same rules (principle 11):

- The Star Citizen folder (for example `…\Roberts Space Industries\StarCitizen`) has one environment folder for each game environment, for example `LIVE` and `PTU`. An environment folder is a direct subfolder with a `Game.log` or a `build_manifest.id`. The folder of the launcher (`Roberts Space Industries`) gives its folder `StarCitizen`.
- The connector reads only `Game.log` and the `.log` files in `logbackups/` of each environment folder. It reads no other file of the game.
- It reads the game environment and the build number from the header of each log file, and gives both to each entry of the same file (decision 17).
- When it reads a line, it replaces each IP address in the raw line with a fixed marker (decision 22). Thus the own entries on the machine (for example in the Log Analyzer) also show the marker, and an entry has the same key on the machine and in SAM.
- In the browser runtime, it uses the File System Access API: the handle of the selected folder is in IndexedDB, a Web Worker parses the files, and a reader reads only the new bytes of a file.
- The regex engine of the desktop companion has a backtrack limit. A line whose try stops at this limit gives no entry there, and the desktop companion counts these lines in its diagnostics log.

### The gRPC connector

The [gRPC interface of the game client](./grpc-interface.md) has these results for the architecture:

- No browser can use the interface (see [Browser access](./grpc-interface.md#browser-access)). Thus the gRPC connector runs only in the desktop companion.
- The game client supplies named actions (for example `v_open_all_doors`) and applies them itself. Thus the actions of the Remote Control Program need no simulated input. The capability `game_actions` contains all game actions of the interface (`GAME_ACTIONS` in [gameActions.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/gameActions.ts)), also `v_self_destruct`, `v_eject` and the emergency exit (decision 64). A game action that is not in this list cannot be requested.
- The gRPC interface is the source of truth for the state of the game client. `Game.log` does not always show the actual state. Thus the states come from the gRPC connector. The log file connector supplies only the feed of the log entries.
- The connector is a pass-through (decision 47): it uploads the frames without a change, and the relay derives the values of the states (see [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames)).
- The connector gives each frame to the channel client of the desktop companion, with the time when the connector received the frame, and the game environment, the build number and the game version (decision 39). It also gives the frames without a game version (decision 51). The channel client uploads them:
  - It leaves out each frame that is byte-identical to the frame before it. It uploads the other frames in two lanes (decision 74, see [Data flow](./data-flow.md)).
  - The history lane always runs. Every 20 seconds, it sends one frame block (`grpc_frame_block`, see [Protocol](#protocol)) with all these frames. When the owner ends the desktop companion, it sends the last block first.
  - The live lane runs only while the relay asks for it (`live_lane`). It sends the same frames at the interval that the relay gives (`grpc_live_frames`), and never sends a message again.
  - While the game sends only the same frame (for example in the main menu), it uploads blocks without frames. Thus the relay can tell an unchanged game from a closed game.
  - Without a connection to the relay, it keeps the frames of the last 10 minutes as compressed blocks in its memory. After the reconnect, it uploads them in their order (decision 73). The live lane does not wait for them. Nothing of them is on the disk. It removes them when the owner turns off the switch of the connector or signs out, and when the owner loses the access.

The [requirements for the gRPC connector](./grpc-interface.md#requirements-for-the-grpc-connector) are in the document of the interface.

## Capabilities

All parts share one catalog of capabilities: the runtimes, the relay and the consumers. An entry of the catalog has these fields:

| Field | Meaning |
| - | - |
| Id | A name in lowercase snake_case, for example `player_status`. All versions have the same id. |
| Version | An integer. A released version does not change. |
| Kind | State, feed or action. |
| Schema | The Zod schema of the value or of the parameters of the action, with a limit for each array and each string. For an action, the parameters are the name of the game action and an optional hold time. All actions have the same results (see [Action lifecycle](#action-lifecycle)). |
| Upload interval | For a feed: the minimum interval between two batches of a runtime. |
| History interval | For a field of a state: the minimum time between two rows of its history (`STATE_FIELD_DEFINITIONS` in [stateFields.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/stateFields.ts), see [History](#history)). |
| Stale time | For a state: the age after which a consumer shows the value as stale. |
| Sensitivity | Normal or high (for example the location or the wallet balance). It is a fact for the choice of the defaults. The sharing popover shows no warning for it. |
| Time to live | For an action: the time after which a runtime does not apply the request (result `expired`, see [Time](#time)). |
| Game actions | For an action of the gRPC connector: the names of the game actions that it uses, whether each one accepts a hold time, and the maximum hold time. |

The kinds:

- **State:** a value that changes, for example the health. The latest value is the current state. The relay keeps the history of the values.
- **Feed:** entries that the relay appends, for example the log entries. Each entry has a time and a unique key. The relay uses the key to remove duplicates (for `log_entries`, see [Log Analyzer](#log-analyzer)).
- **Action:** a request from a consumer to the game client, and a result from the runtime.

When more than one runtime or connector supplies the same state, one rule decides which value applies:

1. The catalog gives a priority of the connectors for each capability (planned, [#2296](https://github.com/simonknittel/sam/issues/2296)). The value of the connector with the higher priority applies. Example: the gRPC connector before a connector that reads the screen, because the gRPC interface gives the actual state of the game client.
2. Inside the same priority (for example two runtimes with the same connector), the newest observation applies.
3. When the value of the higher priority is stale, the value of the next priority applies (planned, [#2296](https://github.com/simonknittel/sam/issues/2296)).

Examples:

| Capability | Kind | Connectors |
| - | - | - |
| `log_entries` | Feed | Log file |
| `player_status` | State | gRPC |
| `wallet_balance` | State, high sensitivity | gRPC |
| `location` | State, high sensitivity | gRPC |
| `game_session` | State | gRPC |
| `game_actions` | Action | gRPC (all game actions, for example `v_open_all_doors` and the `emote_*` actions) |

- `player_status` (label "Spieler- und Schiffsstatus", version 4) has five parts. Each part can be empty (decisions 53, 61 and 69):
  - `vitals`: the vitals, the seat and the surroundings of the player, the handle (`player_name`), the operator mode and the CrimeStat.
  - `vehicle`: the powered vehicle in which the player sits: its names, the speed, the fuel, the power, the lights, the doors, the landing gear, the warning lamps, the master mode, the shields, the hull health, the flight settings and the quantum travel. A value that the game does not give is null, for example the shields of a vehicle without shields.
  - `weapons`: the settings of the weapons, and the weapons of the seat with their power and their readiness.
  - `tracked_contract`: the contract that the player tracks in the mobiGlas (decision 66). Its title is null when the game gives none (decision 75).
  - `last_life_event`: the last spawn, death, respawn or downing of the player, with its time (decision 70).
- `location` (label "Standort") has the locations from the system down to the area, the jurisdiction and the armistice zone. `game_session` (label "Spielsitzung") has the state of the game (main menu, loading or universe), the game mode and the debug info of the setting "Game Telemetry Debug Info". `wallet_balance`, `location` and `game_session` are separate states (decisions 53 and 61).
- A capability that leaves the catalog keeps its id and its label as a deprecated id (`DEPRECATED_CAPABILITY_IDS` in [catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts)). Thus old audit events and revoked grants show it. The relay accepts no value of it and no announcement that names it, and the forms of the grants do not offer it. The deprecated ids are `player_vitals` and `ship_status`, whose data `player_status` contains (decision 53).

### Field mappings of the gRPC frames

The relay derives the values of the states of the gRPC connector from the frames (decision 48). A mapping decodes the wire format of protobuf and gives the values of the states.

- A mapping is TypeScript code in `packages/domain`: a pull request reviews it, and the shared test data of the gRPC frames tests it (see [Shared test data](../../../remote-control-program-fixtures/README.md#grpc-frames)). It is not data in the database. A mapping decodes the frames with the code that `protoc-gen-es` generates from the official `.proto` files ([gameTelemetryProto/](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/gameTelemetryProto/README.md), decision 68). A test fails when the generated code is not current. A strict check of the bytes comes first ([protobufWireFormat.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/protobufWireFormat.ts)): the generated decoder does not refuse a wrong wire type or packed values that end within a value.
- Each mapping has a version. Each derived value records it (principle 13). A released mapping version does not change: a change of the fields or of the rules is a new version.
- The sources of a mapping are the official schema and our own recordings, never community definitions of the interface (decision 49). Mapping version 4 (start version `5.0`, decisions 69 and 75) reads the [field map of 5.0](./grpc-interface.md#field-map-of-50). Its rules are in [grpcFrameMappingV4.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/grpcFrameMappingV4.ts).
- Mapping version 1 (start version `4.10`, the [field map of LIVE 4.10.3](./grpc-interface.md#field-map-of-live-4103)) and the mapping versions 2 and 3 (start version `5.0`) are retired: they derived older versions of `player_status`, which the relay no longer accepts (decision 56). The registry has no entry below `5.0`, thus the frames of LIVE 4.10.3 give only raw frames. The code of the retired mappings is in the Git history. The generated code has only the current schema: a mapping for a different schema needs its own generated code. The [shared test data](../../../remote-control-program-fixtures/README.md#grpc-frames) has synthetic frames of 5.0 for mapping version 4 (`cases-5.0.json`).
- The registry of the mappings (`GRPC_FRAME_MAPPING_REGISTRY` in [grpcFrameMappings.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/grpcFrameMappings.ts)) is a list of entries in the order of their start versions. Each entry has a start version and a mapping, or "none". The relay selects the entry with the game version of the block (decision 49):
  - The relay compares two versions part by part as numbers: `4.9` is lower than `4.10`, and `4.10` is equal to `4.10.0`.
  - A build uses the entry with the highest start version that is not higher than its game version. The game environment is not a part of the selection. Thus each newer build (LIVE, PTU or a different game environment) uses the newest mapping until the owner of SAM adds a new entry. A mapping from the recordings of a PTU (for example with the start version `5.0`) applies to LIVE when LIVE gets this version.
  - A start version has the first two or three parts of a game version. The fourth part does not increase from one version to the next (`4.10.201.48085` on 4.10, `5.0.202.10025` on 5.0).
  - The registry has one entry: `5.0` with mapping version 4.
- The relay derives no values of the states from a block without a game version, with a game version below the first start version, or in an entry "none" (decision 50). It stores the raw frames of such a block too (see [History](#history)).
- The generated code knows the types of the official schema. A field with the label `optional` that the frame does not have is null. Each other absent field has its default value (proto3).
- A value outside of the schema of its capability empties only its part. The parts are `vitals`, `vehicle`, `weapons` and `tracked_contract` of `player_status`, `jurisdiction` of `location` and `debug` of `game_session`. The other parts stay. A value that is not valid also with the empty parts gives no value of its capability, for example a negative wallet balance or a location without a level.
- The tracked contract (decision 66): the game sends the details of a tracked contract once for each revision of them. The other frames have only the number of the revision. The mapping tells for each frame whether it has the details, a tracked contract without details or no tracked contract (`TrackedContractInFrame`). The relay keeps the last details of each runtime in its memory (`StateUploadMemory`), and gives them to `tracked_contract` of the next frames without details, in the order of the frames. A frame without a tracked contract or without the part of the player (for example in the main menu) forgets the details, and so does a gap in the frames. Without details in the memory, `tracked_contract` is empty.
- The life events (decision 70): the game sends a spawn, a death, a respawn and a downing only in one frame. The mapping gives the last life event of each frame, and the relay looks at each frame. It keeps the last life event of each runtime with the time of its frame, and gives it to `last_life_event` of the next frames. A frame without the part of the player clears it.
- A frame that does not decode gives no values of the states. The relay stores it as a raw frame, logs the error with the game version and without a value of the frame, and counts it in its metrics with the mapping version. Thus the owner of SAM sees in Grafana when a new build breaks the decode of its mapping, and the log tells the game version.

## History

The relay keeps all uploaded data permanently: the history of each state, the raw frames and all feed entries. Control UIs can use it for the history and for statistics.

- The relay stores the history of the states and the raw frames in TimescaleDB, an extension of PostgreSQL (decision 7). The feed entries are in normal tables (for example `LogAnalyzerEntry`). The relay never changes or deletes the data of the history and of the raw frames.
- The relay looks at each frame of a block, also at the frames from the time without a connection. Thus also a value that the game sends only in one frame gets into the history.
- The history of the states has one row for each change of one field (decision 42): the JSON path of the field (for example `vehicle.quantum_travel.state`), the time of the observation, and a number, a text, a flag or no value (`RemoteControlProgramFieldHistory`). The kind of a field decides which changes get a row:
  - Codes, flags, texts, counts and times: each change, for example the wallet balance. A new life event always writes its type and its time, thus two deaths one after the other are two events.
  - Measurements (for example the speed and the heart rate): a maximum of one row each second. The debug info of the game: a maximum of one row every 10 seconds. The relay holds a faster change back, and writes the value at the next observation after this time.
  - The clock of the universe has no history, because it always changes.
- A change from or to "no value" always gets a row. A part without a value (for example `vehicle` without a vehicle) gives a row without a value for each of its fields.
- The periods (`RemoteControlProgramObservationPeriod`) tell when a runtime observed the game. A period starts with a row for each field that has a value, and the relay moves its end with each upload. Thus the history can tell an unchanged value from a closed game. A period ends at a gap: a new call of `TelemetryStream`, missing frames, a pause above the stale time, a different game environment, build or mapping, a failed write, an upload with too many changes (see [Limits](#limits)), or a restart of the relay service.
- Each period records the runtime, the connector with its version, the mapping version, the game environment and the build number (principle 13, decision 17). The mapping version also tells the versions of the capabilities. The rows refer to their period.
- The raw frames (decision 52): the relay stores all frames of each accepted block, also of a block without values of the states (see [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames)). A row of `RemoteControlProgramFrameBlock` has one frame block with its context and the game version. Each minute, the relay merges the blocks of the last minutes into one block for each minute: the frames repeat most of their bytes, thus a larger block compresses better.
- Only the owner reads the own raw frames: the read use case `readOwnLatestRawFrame` (the tRPC procedure `remoteControlProgram.readOwnLatestRawFrame`) gives the newest raw frame of all runtimes of the owner, with its context and the mapping version of its game version. It decodes the frame into a flat list of fields (`rawFrameFields.ts`): the path of field numbers (for example `3.2.10.1`, and `4.4[1].1` for the second of a repeated field), the official name of the generated schema of the mapping (for example `vehicle.state.shields.level`, or none for an unknown field), the kind (integer, 32-bit float, 64-bit float, text, bytes, packed floats or empty) and the value. Thus the owner sees all fields that the game sends, also the fields that no state contains (decision 40). No grant gives the raw frames of a different owner.
- The relay keeps the current state separately: one entry for each owner, capability, connector and runtime, which each accepted value of the runtime replaces. The entry of a runtime that the owner does not use any more stays. The history intervals limit only the history, not the current state. A read gives the entry with the newest observation of each owner and capability: each state has one connector, thus the priority of the connectors (see [Capabilities](#capabilities)) has one entry. A current state of an older capability version gives no value at a read, because the relay derives only the current version (decision 56).
- The read use case `readStateFieldHistory` gives the history of one field of one owner in a time range, with an optional game environment, and the times in which a runtime observed the game. It selects the oldest rows, the newest rows, or the rows for a graph (the first, the last, the lowest and the highest row of each part of the range, and the rows around each time without a value, thus each peak and each gap stays). It does not change the rows (decision 44), with one exception: a value that continues from before the range, or from before the time that the viewer can read, gets a row at this time. The time of its change is not visible. The [aUEC Wallet](#auec-wallet) and the [Game Telemetry Inspector](#game-telemetry-inspector) use this read.
- The read use case `listStateFieldGameEnvironments` gives the game environments of the history of one field of one owner, in the rows that the viewer can read (decision 46).
- A consumer calculates its statistics from the rows that the viewer can read (decision 44).
- The tables are normal models in the Prisma schema, and the hypertables have the time in the primary key. The SQL migrations add only what Prisma does not know: `create_hypertable`, the compression and the CHECK constraints. A table outside of the Prisma schema is not safe, because `prisma db push` and `prisma migrate dev` compare the database with the schema and can drop the table. The shadow database of Prisma also needs the extension.
- The grants apply to the stored data like to the other data (see [Effective access](#effective-access)).
- The local access layer decides which data the relay stores. The owner cannot withdraw or delete stored data (decision 12), but decides with the history grants who reads the older data. The sharing popover tells the owner this before the first upload.

## Channels

A channel is the transport of a capability. The runtime and the relay select the transport. For an overview with diagrams, see [Data flow](./data-flow.md).

| Direction | Content |
| - | - |
| Up: runtime to relay | Feed entries within seconds, the frames of the live lane several times each second while a viewer watches, and the frame blocks of the history lane every 20 seconds. The runtime sends a maximum of one batch of each feed capability, and one frame block, in the minimum interval of the catalog. |
| Down: relay to runtime | Action requests, and the interval of the live lane. |
| Out: relay to consumer | New values and new entries within seconds. The action result is the answer of the request (decision 62). |

- An action is a pair of messages: the request goes down, and the result goes up.
- Up and down: each runtime keeps one WebSocket connection open to the relay service (see decision 14). The connection carries both directions, for the browser runtime and for the desktop companion.
- Out: the relay service sends the messages to the consumers through Soketi with the Pusher protocol (`apps/app/src/modules/pusher`). Each viewer has a private channel of the Remote Control Program (`private-remote-control-program-<citizen id>`). The relay checks the grants for each message and sends one copy to each viewer with access. The use case of the revocation of a grant also sends an event without data to this channel (see [Delivery to the consumers](#delivery-to-the-consumers)).
- The channel of the Remote Control Program is separate from the channel of the notifications (`private-citizen-<citizen id>`). An admin who assumes a user gets the notifications of the user, but must not get the data of the Remote Control Program (decision 4). Thus the app refuses the subscription of the channel of the Remote Control Program in such a session.
- Out: the relay collects the changes for each viewer and sends a maximum of one message to each viewer in an interval. For the states, the control UI gives the interval (`update_interval` of the request, `LIVE_UPDATE_INTERVALS` in [catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts)): 250 ms for the Game MFD, also for the other citizens of its group widgets, and 1 second for the lists and the Game Telemetry Inspector. For the feed entries, it is 2 seconds. Example: a lineup with 30 citizens, who all watch the lineup and send one update each second, gives 900 messages each second without this rule, and 30 messages each second with it.

### Delivery to the consumers

- A control UI tells the relay (through the app) which owners and capabilities it watches, with a lease that it renews. A control UI of the states renews the lease through `watchCurrentStates()` of the Remote Control Program. A consumer with its own permission renews through its own use case, which checks the permission first (decision 24). Thus a removed permission of the consumer stops the delivery when the lease expires. The lease of a control UI of the states also has the interval of its messages. The relay sends messages only to the viewers that watch. Thus a grant with the grantee kind "Everyone", "Role" or "Event participants" does not send a message to each citizen with access. The lease also tells the admin mode of the viewer at its last renewal. The relay checks the admin role together with the access. Admin mode counts while one lease of the viewer has it, because all control UIs of a viewer share one channel. Thus its end in one browser applies when the last lease with admin mode expires.
- The relay checks the access of the viewers when it accepts new data (principle 5), with their current roles and their current memberships of the events of the grants. It sends to each viewer only the data that the viewer can read (see [Effective access](#effective-access)). For a feed, it checks each batch. For the states, one check covers all states of an owner, and the relay uses it again for 2 seconds. A message with states needs a check that is not older than 5 seconds, and a feed entry waits a maximum of 10 seconds for its message. Thus a revoked grant or an ended lease stops the states a maximum of 5 seconds later, and the feed entries a maximum of 10 seconds later.
- A feed cannot use a check again: a control UI renews its lease before it reads the snapshot, and an older check without the lease would lose the entries between them. A new state replaces the older state. Thus a new lease can miss a state: the snapshot of the consumer has it.
- The app tells the relay each new, changed and ended lease of the states (`POST /internal/watch-leases-changed`). The relay then checks the viewers of the owner again:
  - It turns the live lane of the owner on at the smallest interval of the viewers with live access, and off without such a viewer. While the live lane is on, the relay also checks the viewers every 2 seconds. Thus a failed message of the app and an expired lease do not keep it on.
  - A viewer with a new lease gets the full states at once.
- A message with states has only the changed fields of each state since the last message to this viewer. The viewer gets the full state every 10 seconds (`FULL_STATE_INTERVAL_MILLISECONDS`). A change names the state to which it applies. After a lost message, the changes do not apply, and the next full state corrects the value.
- Both lanes give the values of the same frames, and the values of the live lane arrive first. The relay and the control UI keep the newer observation, thus a block of the history lane does not move a value back.
- When a control UI of a feed opens, it reads a snapshot of the current values with a cursor. Then it gets the changes through Soketi. After a reconnect of Soketi, it reads the changes since its cursor.
- A control UI of the states (for example the [lineup status](#lineup-status)) sends one request (the procedure `remoteControlProgram.watchCurrentStates`). The request renews the leases of all its capabilities when the renewal is due (each 60 seconds), and then reads the snapshot. Thus no value falls between the snapshot and the first delivery.
  - While its channel is subscribed and its lease is valid, the control UI sends the request each 60 seconds. Else it sends the request every 5 seconds, for example without a relay service, without a connection to Soketi, or with too many leases of the viewer. After a failed request, it also sends the request every 5 seconds, and the next request renews the leases. Thus a valid lease brings back the interval of 60 seconds. After a refusal of the app (no permission, or an ended session of the browser), it removes all values, ignores the deliveries, and sends the request each 60 seconds. It also sends the request at once after each subscription of its channel.
  - The renewal of a valid lease that covers the owners is one update for all capabilities. Only a new, an expired or a wider lease takes the lock of the viewer, checks the limit of the leases and deletes the expired leases of the viewer.
  - The snapshot gives the end of the live access for each owner and capability: the latest end of the valid live grants that give the access, or none (the owner, a live grant without an end, only a history grant, or no access). The control UI removes the values at this time and reads again. It moves the end to the clock of the browser with the time of SAM in the answer, thus a wrong clock of the browser does not keep a value longer.
  - When the owner creates or changes a live grant, or revokes a grant, the use case sends the event `remote_control_program_access_changed` to the channel of each viewer who watches the owner and whom the grant names as a grantee at this time. For a change, this includes the grantees before the change. The viewer watches the owner with a valid lease of the owner for a state capability of the grant. The grantee rule is the rule of the delivery of the relay: the citizen of the grant, a citizen with one of the roles of the grant, a member of the event of the grant, or each viewer for "Everyone", without the exceptions of the grant. The control UI reads again at once. The event has no data and no ids. Thus it tells the viewer only that an owner that the viewer watches created, changed or revoked a grant for the viewer, and nothing about the grants to other citizens. The consumers of the feeds do not listen to the event, thus they do not get it. A failed event does not fail the use case: the values then come or leave with the next request.
  - A delivered value of an owner and a capability that the last snapshot marked as not shared stays out. It can come from a new grant, or from a check of the relay before the end of the access. The control UI reads again within 5 seconds. After a snapshot with a new access, it makes new leases, thus the relay sends the full states at once.
  - After 5 seconds, a hidden tab ends its leases, sends no requests and stops all its timers. A page that closes ends its leases at once, with a request that continues after the page ([keepaliveRequest.ts](../../../pnpm-monorepo/apps/app/src/trpc/keepaliveRequest.ts)). Without this request, for example after a crash of the browser, the leases expire. When a hidden tab is visible again, it removes the values whose access ended and sends the request at once. The request makes new leases.
  - Limit: a removed role, a member who leaves an event, a deleted event and a removed permission send no event. The relay sends no new values after its next check, but the old values stay on the screen until the next request, a maximum of 60 seconds. They also become stale. The same applies to a value that leaves the live window.
- A batch for a viewer stays below the size limit of a Soketi message. A larger batch goes into more messages.
- The active tab of the browser runtime gives its local data to the other tabs of the same citizen in the same browser through a BroadcastChannel.

## Relay

- The relay is a set of use cases in `application`: accept a frame block, derive the states of a live message, merge the frame blocks, append feed entries, read the current state, the history and the feeds, describe the access of a viewer, announce a runtime, request an action and report an action result, manage grants, manage access requests (planned, [#2288](https://github.com/simonknittel/sam/issues/2288)).
- The relay service is a separate host, outside of the Next.js app and Vercel (see decision 14). It keeps the WebSocket connections of the runtimes and calls the use cases. It builds its own application context, like each host (see [Code structure](../code-structure.md#the-layers)).
- The app and the MCP server call the grant use cases directly. They call the read use cases through the use cases of the consumers (decision 24). They send an action request to the relay service through an internal HTTP endpoint (`POST /internal/request-action`, decision 62). The endpoint waits for the result of the runtime and answers with it, after a maximum of `ACTION_RESULT_WAIT_MILLISECONDS`: the time to live and 2 seconds. The endpoint accepts only requests with a short-lived ES256 token of the app for this one request, like the internal endpoint of a ban, and only once for each request id.
- Each use case validates its input with the schema of the catalog.
- The use case of a frame block (`publishGrpcFrames()`) checks the block, selects the mapping with the game version, and derives the values of the states of each frame (see [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames)). One transaction stores the raw frames, the changes of the fields with their period (see [History](#history)), and the newest value of each state as the current state. A value that is older than the stale time does not become the current state and does not go to the viewers: it waited for the connection.
- The use case of a live message (`publishLiveGrpcFrames()`) derives the values in the same way, and gives them only to the delivery. It writes nothing to the database. The relay service keeps the newest live frame of a connection in its memory for the [Game Telemetry Inspector](#game-telemetry-inspector).
- The rate limits of both lanes limit the uploads (see [Limits](#limits)), and the delivery sends a maximum of one message to each viewer in an interval (see [Channels](#channels)). A block without frames is a new observation of the last values. Thus the values stay current in the main menu, and become stale when the game stops.
- The relay service runs as one instance. It keeps the state of the last upload of each runtime in its memory (`StateUploadMemory`): the position in the stream of the frames, the last rows of the fields, the last values, the details of the tracked contract, the last life event and the difference of the clocks. It keeps them after the end of a connection, because the desktop companion continues its stream after a reconnect. After a restart of the relay service, the first upload of a runtime reads the position and the last frame from the database, and starts a new period.
- Each use case applies the Unleash flag of the Remote Control Program and the remote access layer (see [Effective access](#effective-access)).
- The read use cases give the raw data with a fixed maximum of rows for each read (decision 44).
- The read of the feed entries has optional filters: a list of owners (like the read of the history), the log entry types and the game environment (a value, or null for the entries without a game environment). The filters apply to the snapshot and to the changes. The inputs of the read of the history are in [History](#history).
- The relay sends an action request to one runtime of the owner: an open connection whose last announcement has the switch of the actions on. When more than one runtime qualifies, the runtime with the newest presence gets the request. The relay sends the request only through the connection of this runtime. Only the gRPC connector applies actions, thus the priority of the connectors does not apply.
- The relay applies limits (see [Limits](#limits)).
- The relay writes audit events for the grants, the access requests (planned, [#2288](https://github.com/simonknittel/sam/issues/2288)) and the action requests: one event for each request with its result (`REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED`). It writes no audit event for each upload. For the uploads of the feed entries, it writes counts for each runtime connection, not for each batch. For the frame blocks and the values of the states, it writes no audit events: the metrics of the relay service count them. Thus the realtime uploads do not make `AuditEvent` large (see decision 7). New audit event types obey the [code conventions](../../development/code-conventions.md#audit-event-types).

### Action lifecycle

The use case `requestGameAction` (in `packages/application/src/remoteControlProgram/actions/`) requests one game action. The app and the MCP server call it.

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

- The checks of the app and of the relay service give a result, not an error. Thus each request gets a row in the action log, also a refused request.
- Without a runtime of the owner that is online with the switch of the actions on, the app answers `unavailable` at once, without a call of the relay service (see [Presence](#presence)).
- A hold time is only for a holdable game action, and a maximum of 10 seconds. The use case refuses a different hold time with an error.
- The relay service waits a maximum of `ACTION_RESULT_WAIT_MILLISECONDS` (the time to live of 10 seconds and 2 seconds) for the result, then the result is `expired` (decision 62).

The result of a request is one of these. The reasons are `ActionResultReason` in [actionRequests.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/actionRequests.ts):

| Result | Meaning |
| - | - |
| `applied` | The connector applied the action. |
| `refused` | The app, the relay service or the runtime refused the request. The reason tells why: the Unleash flag (`program_turned_off`), the permission (`permission_missing`), the remote access layer (`no_valid_grant`, also for an action that no grant names), the rate limit (`too_many_requests`, also when too many requests wait for the game in the desktop companion), or the local access layer (`actions_off`). |
| `unavailable` | No runtime of the owner is online with the switch of the actions on (`no_runtime`), or the app has no relay service or cannot reach it (`relay_unavailable`). Only the app and the relay service give it. |
| `expired` | The time to live ended before the runtime could apply the action (`time_to_live_ended`), or the relay service got no result in time (`no_result`). |
| `failed` | The connector tried to apply the action, but the game client did not accept it. The reason is the status of the game (for example `rate_limited` or `action_map_inactive`, see [TriggerGameAction](./grpc-interface.md#triggergameaction)), or a problem of the runtime: no connection to the game (`game_not_connected`), no passphrase (`passphrase_missing`) or a wrong one (`passphrase_wrong`), no answer of the game in time (`game_not_answered`), an answer that is not valid (`response_not_valid`), or another gRPC status of the call (`grpc_status_<n>`). |

### Protocol

The runtimes and the relay service use one protocol over the WebSocket connection. It is a part of the shared definitions (principle 11), because TypeScript and Rust implement it. [protocol.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/protocol.ts) defines the current version and the minimum version, the messages, the reasons to close a connection and their close codes.

- Each message has an envelope: the type of the message, an id, the version of the protocol and the content.
- The handshake: the runtime sends the version of the protocol and its own version. The version of the handshake applies to the full connection.
- The relay service accepts the versions from the minimum version to the current version (decision 41). A runtime of a version below the minimum gets `update_necessary`, and then tells the owner to update. A runtime of a version above the current version gets `protocol_version_too_new`.
- The relay service accepts only the current version of each feed capability (`CAPABILITY_CATALOG` in [catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts)). No runtime uploads a value of a state: the relay derives the current version (decision 56). The relay service accepts frames only with the current version of the gRPC connector (`GRPC_CONNECTOR`).
- The relay service acknowledges each upload, except the messages of the live lane. The runtime sends an upload again until it gets the acknowledgement.
- A resend is a new message with a new id. Thus the relay cannot remove duplicates with the id of a message. Each feed entry has a unique key (for `log_entries`, the hash of the entry, see [Log Analyzer](#log-analyzer)), and the relay stores an entry with a key that it already has only once. Each action request has a unique id (`request_id`): the relay service refuses a second request with the same id. Thus a resend after a reconnect makes no duplicate. Each frame has a number in its stream (`stream_id` and `first_sequence`): the relay stores each number once, and a gap in the numbers tells that the connector dropped frames. Thus a resend of a frame block changes nothing.
- The actions use the message `action_request` (down) and the message `action_result` (up). The relay service answers an `action_result` with an `ack`.
- The history lane uses the message `grpc_frame_block` (up). A runtime sends the next block only after the `ack` of the block before it, because the tracked contract and the life events need the frames in their order.
- The live lane: `live_lane` (down) gives the interval or turns the lane off, and `grpc_live_frames` (up) has the changed frames since the last message. Neither message gets an answer. The frames of both lanes go up as binary messages, with a JSON header and the compressed frames ([binaryUpMessages.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/binaryUpMessages.ts)). Each message is compressed alone.
- A runtime can send a result again on a new connection after a reconnect: the relay service accepts it while the request waits. The relay service ignores a result after the end of the wait, and the action log keeps `expired` (decision 65).

### Connection and tokens

- A runtime connects with a short-lived connection token (for example 120 seconds), and renews it over the open connection, like the collab tokens of the wiki. The relay service closes a connection without a valid token.
- The runtimes get the connection token from the route `POST /api/remote-control-program/connection-token` with the body `{ "runtime_id": "<uuid>" }`. The answer is `{ "token", "relay_url", "citizen_id" }` (`relay_url` is null when the app has no relay service). The schema of the answer is `connectionTokenAnswerSchema` ([`connectionTokenAnswer.ts`](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/connectionTokenAnswer.ts)), and the [shared test data](../../../remote-control-program-fixtures/README.md#connection-token-answers) has examples of the answer. The browser runtime uses the session of the app. The desktop companion sends its OAuth access token in the header `Authorization: Bearer <token>`, and never a session: then the connection token contains the id of the OAuth grant and no admin mode. Status codes:
  - `400`: the body or the `Authorization` header is not valid.
  - `401`: no session, or the access token is not valid, its grant is revoked or its user is banned (with a `WWW-Authenticate` challenge). The route checks the access token before the body.
  - `403`: no clearance of the app, no citizen or no `remoteControlProgram;use`, or a banned user of a session.
  - `503` for an access token, `409` for a session: the app has no signing key.
- The relay service accepts the runtime kind `desktop_companion` only with a connection token from an OAuth grant, and the kind `browser` only with a token from a session.
- The token tells whether admin mode was on in the app. The relay service applies it only to an admin. The end of admin mode applies at the next renewal, and at the latest when the relay service closes the connection without a renewal.
- When a runtime connects and at each renewal, the relay service checks the OAuth grant of the desktop companion and the ban of the user. Thus a revocation or a removed permission stops a connection at the next renewal (the close reason `access_denied`), and at the latest when the token expires.
- The token of a renewal must have the user, the citizen and the OAuth grant of the token of the `hello`. Else the relay service refuses the renewal.
- A ban also closes the connections of the relay service, next to the connections of Soketi and of the wiki editor.

### Presence

- The relay service stores the announcement of each connected runtime in the database, with a lease. The runtime sends a heartbeat (for example each 15 seconds), and the relay service renews the lease. A runtime without a valid lease is offline.
- The presence of a desktop companion also keeps the OAuth grant of its connection token. Thus the sharing popover shows which sign-in is online.
- The app and the MCP server read the presence from the database. Thus they answer an action request with `unavailable` immediately when no runtime of the owner is online with the switch of the actions on.
- A runtime connects again after a random delay that grows with each failed attempt.
- A restart of the relay service closes the connections in a controlled way, and the runtimes connect again.

### Time

- Each value has two times: the time of the observation and the time of the arrival (from the relay). The relay replaces a time of the observation in the future with the time of the arrival. It does not limit how old the observation of a feed entry is, because the owner can upload older entries on an explicit request (decision 27).
- A frame block and a live message have the time of their upload on the clock of the machine (`sent_at`). The relay adds the difference between its own clock and this time to all times of the message. Thus the frames from the time without a connection keep their real times, also with a wrong clock. The difference also contains the time of the delivery. Thus the relay uses the lowest difference of the messages of the last 40 to 80 seconds. Both lanes share it ([runtimeClock.ts](../../../pnpm-monorepo/packages/application/src/remoteControlProgram/states/runtimeClock.ts)), because the control UIs compare the times of their values.
- The relay accepts the frames of the last 11 minutes: the 10 minutes of the buffer of the connector, and one minute for the upload. It moves an older time to this limit. The times of a runtime never go back.
- A log entry has the time of its raw line when the pattern has one. An entry whose pattern has no time of its own (`takesTimeOfPrecedingLine`) takes the time of the last line with a timestamp before it in the same log file. Without such a line, the connector makes no entry.
- The gRPC frames contain the clock of the game, but SAM does not use it (decision 72). The gRPC connector uploads each frame with the time when it received the frame, and the relay gives this time to the derived values and to the raw frame.
- The live window, the validity periods of the grants, the stale time and the history interval use the time of the relay.
- The consumer client of the states gets the time of the app with each snapshot. It adds the difference to the clock of the browser, and compares the time of the arrival with the result. Thus a wrong clock of the browser does not change the ages and the stale state.
- An action request has a relative time to live (10 seconds), not an absolute time. Thus a wrong clock on the machine does not change it.

### Limits

The relay service limits:

- the upload rate for each feed capability and runtime, and of the frame blocks of each runtime (the minimum intervals of the catalog), also across reconnects,
- the live messages of each connection: the interval that the relay gave, and the messages that wait. The relay service drops a message above these limits. This is not an error, because the next message replaces it, and the history lane has all frames,
- the changes of the watch leases of each viewer: above the rate, one check follows later for all of them,
- the watch leases of each viewer for each capability. At the limit, a new lease replaces the leases whose renewal is overdue, because their pages closed,
- the frames and the bytes of a block and of a live message, and the bytes of a frame (`GRPC_CONNECTOR` in [catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts)),
- the entries of a repeated field of a frame: a frame with more than 256 entries does not decode, and the relay stores it only as a raw frame,
- the rows of the history of one upload: above 10,000 rows, the history gets only the last values of the upload, as a new period. The raw frames have all values,
- the uploaded entries of each owner in each hour,
- the `hello`s of each owner,
- the `heartbeat`s, the token renewals, the `announce`s and the requests for the own entry keys of each connection,
- the size of each message,
- the number of runtimes for each owner,
- the connections that wait for their `welcome` (the proxy limits the connections for each address),
- the number of access requests for each citizen (planned, [#2288](https://github.com/simonknittel/sam/issues/2288)),
- the action requests of each requester to each owner: 5 at once, then 2 in each second. The app runs serverless, thus the limit is in the memory of the one instance of the relay service ([actionRequests.ts](../../../pnpm-monorepo/apps/relay/src/actionRequests.ts)). It counts each request that reaches the relay service, also a request without a runtime. A request that the app answers itself (for example without a grant) does not count.
- the rows of the action log of each requester to each owner: 20 in 10 seconds. The app counts the rows in the database before its own checks ([requestGameAction.ts](../../../pnpm-monorepo/packages/application/src/remoteControlProgram/actions/requestGameAction.ts)). A request over the limit gets an error and no row, thus a requester without a grant cannot fill the action log and the audit log of an owner.

A runtime that breaks a limit gets an error. Repeated errors close the connection. A message that is larger than the limit closes the connection at once with the WebSocket code 1009 (message too big), before the relay service reads the message. The values are in `RELAY_LIMITS` in [catalog.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts), next to `RUNTIME_LIMITS`, the timings that both runtimes share. The export of the shared definitions gives both to the desktop companion. The values of the limits that only the relay service applies are in the modules of the relay service (see the [relay README](../../../pnpm-monorepo/apps/relay/README.md#modules)).

## Access layers

### Effective access

A viewer can read the data of a capability of an owner only when all these conditions are true:

1. The Unleash flag of the organization permits the Remote Control Program.
2. The viewer has the permission to use the Remote Control Program (`remoteControlProgram;use`). Admin mode replaces this permission (decision 4).
3. The viewer is the owner, or a grant of the owner gives the data to the viewer (decision 30):
   - live data: a valid live grant on the capability whose validity period contains the time of the observation (decision 8).
   - older data: a history grant on the capability that the owner did not revoke (decision 31).
4. The local access layer of a runtime of the owner lets the capability leave the machine. For a capability of the gRPC connector, the switch of the connector is on. Without this condition, there is no data.

- The rule applies to all data: the feed entries, the current states and the history of the states. A current state from before the live window is older data.
- The result for one capability of one owner is the grants of the viewer: the validity period of the valid live grants together, and whether a valid history grant exists. These values do not change with the time of the read. At the time of a read, they give a maximum of two time ranges of the time of the observation: the range of the older data before the live window, and the range of the live grants inside the live window (`getVisibleTimeRanges()` in [grantAccess.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/grantAccess.ts)). The owner reads all own data.
- The use cases of the Remote Control Program check these conditions. Each read filters the rows in its query. The permission of a consumer is not a condition here: a consumer with its own permission checks it in its own use cases (decision 24).
- The read use case `listOwnersOfViewer` describes the access: for the capabilities of the input, it gives each other owner whose data the viewer can read, with the grants of the viewer for each capability. With an action capability, it also gives the game actions that the grants for actions of each owner give to the viewer now. The input also selects the capabilities whose grants list an owner, and whether only a live grant lists an owner. A consumer uses it to show the owners, to tell why data is missing, and to compare the access between two reads. It does not replace the check of the reads and of the requests (decision 45).

A viewer can request an action of an owner only when the conditions 1 and 2 are true, and:

3. The viewer is the owner, or a grant of the owner with the operation `request` on the action capability gives it to the viewer, names the game action (decision 67), and its validity period contains the time of the request. Admin mode does not replace the grant (decision 4).
4. A runtime of the owner is online, and its switch of the actions is on (see [Local access layer](#local-access-layer)).

- `getEffectiveRequestAccess()` in [grantAccess.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/grantAccess.ts) checks the conditions 1 to 3. For a viewer who is not the owner, it gives the game actions that the valid grants for actions of the owner that name the viewer give together. The owner can request all own actions. `canRequestGameAction()` checks one action. A refusal is the result `refused` of the request with `no_valid_grant`, also for an action that no valid grant names, not an error.
- `listOwnersOfViewer` describes this access too (see above).

### Local access layer

- Each runtime has one local access layer. The connectors do not have their own. Thus one rule applies to a capability, independent of the connector that supplies it.
- A rule for a state or a feed is "off" or "on". A rule for a feed can have a filter. Example: the log entry types that the owner shares. The filter exists only in the local access layer. A grant always covers a full capability (decision 10). Only a grant for actions names its game actions (decision 67).
- The gRPC connector has one rule: a switch that uploads all frames or none, off by default (decision 47). The switch covers all capabilities of the connector, also a new capability, and all fields of the frames. A capability of the gRPC connector has no rule of its own. The announcement gives the switch as the rule of the connector in `connector_rules` (see [Announcement](#announcement)). The desktop companion tells the owner at the switch that it uploads all data that the game sends through the interface.
- A feed entry leaves the machine automatically only when a running runtime reads it live, while the rule is on and the runtime is not stopped. The entries from a time without a running runtime stay on the machine. Older entries leave only on an explicit request of the owner with a confirmation (decision 27). The details:
  - The runtime keeps the time of its start in memory. It uploads an entry automatically only when the time of the entry is not before this start and not before the time at which the owner turned on the type of the entry.
  - The end of a switch that turned off the Remote Control Program and a change of the selected folder (the Star Citizen folder, or an environment folder in the browser runtime) set this time to the current time.
  - While the runtime runs, the entries that wait for the connection to the relay stay in memory, and go up after the reconnect. A stop, a quit, a crash or a closed tab loses them. The runtime stores nothing about the automatic upload.
- A rule for an action capability is a switch: on or off, off by default (principle 2). The desktop companion has one switch for `game_actions`, thus for all game actions (decision 63). The switch applies to all requesters: the owner and the citizens with a grant. The announcement gives it in `action_rules`.
- The owner starts and stops a runtime only where it runs: the browser runtime in the sharing popover of this browser. The runtime of the desktop companion runs while the program runs after the onboarding: the owner stops it with a quit of the program. SAM does not start, stop or configure a runtime (decision 23).
- The runtime keeps its rules on the machine: in the browser storage, or in a file of the desktop companion. The relay never writes them.
- The browser runtime applies no actions: its announcement has no action rules, thus the relay sends it no request. It refuses an `action_request` at once with `actions_off`.

### Remote access layer

The two kinds of grants for the data (decision 30):

| Field | Live grant | History grant |
| - | - | - |
| Grantee | See the grantee kinds below. | Citizen, Role or Everyone (see the grantee kinds below). |
| Capabilities | One or more states or feeds. | One or more states or feeds. |
| Operation | `read` | `read_history` |
| Data | The live data of its validity period (decision 8). | All older data of its capabilities, also the data from before the grant (decision 31). |
| Validity | A start time and an optional end time (decision 8). The start can be a maximum of 8 hours before the creation. The sharing popover gives presets that start now: 1 hour, 2 hours, until the end of the event (only for the grantee kind "Event participants", and its default), no end. The end of "until the end of the event" is a copy of the end of the event at the creation (`getEventEndTime()`): a later change of the event does not change the grant. | None. It is valid from its creation until the owner revokes it. |
| Change | The owner can change the grantee, its exceptions, the capabilities and the validity while the grant is active. The start of the grant stays possible, also when it is before the live window. | The owner can change the grantee, its exceptions and the capabilities. |
| Revocation | The owner can revoke it at all times (principle 5). | The owner can revoke it at all times (principle 5). |

- A grant has exactly one operation, and a grant with `read_history` has no end. The database refuses a different grant. A grant with an unknown operation gives no access.
- A change (the use case `updateShareGrant`) has the rules of a new grant, but the operation stays: a live grant never becomes a history grant. The owner can keep the roles and the event of the grant, also when the owner cannot see them any more. The audit event `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2` records the values before and after the change.
- A history grant gives only the stored data: the data that a runtime uploaded while it ran, and the older entries of `log_entries` that the owner uploaded on request (decision 27). The gRPC interface gives no older data, thus the states have no later upload.
- A grant for actions has the operation `request`, the action capabilities (`game_actions`), the game actions that the grantee can request (`actionNames`, at least one, each once, decision 67) and the fields of a live grant: the grantee kinds, the validity and its presets. A grant gives either states and feeds (`read` or `read_history`) or actions (`request`): the use case `createShareGrant` refuses a mix. The database refuses a grant for actions without a game action, and a live grant or a history grant with one. An unknown name of a game action gives no access.

The grantee kinds:

| Grantee kind | Who |
| - | - |
| Citizen | One citizen. |
| Role | All citizens with at least one of the selected roles, at the time of each access. A grant whose roles were all deleted gives no access. |
| Everyone | All citizens who can use the Remote Control Program. |
| Event participants | The active participants (a participation that is not cancelled), the managers (also the members of a manager role) and the organizer of one SAM event, at the time of each access (see decision 16). A participation from Discord without a citizen counts through the Discord account of the citizen. The permission `event;manage` does not make a citizen a member. The owner selects an own event that did not end and that the owner can see (`event;read`): an event where the owner is an active participant, a manager or the organizer. A deleted event gives no access, and the hard deletion of the event deletes the grant. Only for a live grant: a history grant has no end, and the members of an event change, thus it would give all older data to each later member. |

- A grant to roles, to everyone or to event participants can have exceptions (`ShareGrantExcludedCitizen`, a maximum of 50): citizens who get no access from this grant, also when it names them as grantees. An exception applies only to its grant: a different grant of the owner can still give the citizen access. SAM does not tell the citizen about it.
- The owner needs no grant for the own data and the own actions. The local access layer also applies to the own actions.
- The AI agents (MCP clients) of a citizen act as this citizen (decision 9, see [MCP Server](../mcp-server.md)).
- A citizen without a grant can send an access request. The owner gets a notification and decides in the sharing popover. Issue [#2288](https://github.com/simonknittel/sam/issues/2288) adds the access requests.
- The model of a grant is `ShareGrant`.

## Sharing popover

- An item in the top bar (`apps/app/src/modules/shell/components/TopBar/`) and, on a mobile device, in the flyout of the action bar, where it opens a bottom sheet. In both places, it is left of the support button. It follows the notifications popover.
- It has a tab for each of these sections. Without a log folder, the popover opens with the start. Else it opens with the sub-tab of the desktop companion, the first sub-tab of the runtimes. When a control UI opens the popover, it shows the tab that the control UI names, for example the sub-tab of the game logs in the sub-tab of the browser for the log folder.
  1. **Start:** what the Remote Control Program is, and what the runtimes, the connectors, the consumer apps, the grants and the stored data are, from the view of the owner. A matrix shows which runtime supports which connector. Links open the other tabs.
  2. **Grants:** a short text about the three kinds of grants, then three lists, each with a form for a new grant of its kind, and with the same form for the change of each grant: the live grants with their remaining time, the history grants, and the grants for actions with their remaining time. The form of the history grants has no validity. In the forms of the live grants and the history grants, each state has a popover with the names of all its fields (`STATE_FIELD_DEFINITIONS`), because a grant always shares the full state. The form of the grants for actions has the validity of a live grant, no choice of the capabilities (it always gives `game_actions`, decision 64), and a checkbox for each game action, for each category of the game and for all actions (decision 67). No action is selected at the start (principle 2). The list shows for a grant for actions "Alle Aktionen" or the count of its actions, and the names on demand. Below the lists, the open access requests (planned, [#2288](https://github.com/simonknittel/sam/issues/2288)).
  3. **Runtimes:** one sub-tab for each runtime. The popover shows no other browser of the owner.
     - **Browser:** the settings of the browser runtime in this browser (its state, the start and the stop, the autostart), and, below the heading "Connectors", one sub-tab for each connector with its rules of the local access layer (for the game logs: a part with the instructions, the log folder, a part with the types, and a part for the upload of the older entries of a date range). The sub-tab shows the content of its connector directly, thus a problem (for example the browser needs the permission for the log folder again, or the runtime has an error) is visible without a click. A note when the browser runtime needs a click (for example to give the file access again).
     - **Desktop Companion:** one list of the sign-ins of the desktop companion of the owner. Each sign-in shows the device, the time of the sign-in, whether a desktop companion of the sign-in is online (from the [presence](#presence)), and a sign-out. When an active connector of an online desktop companion has an older version, the sign-in asks for an update (a connector is active when at least one of its capabilities leaves the machine, and the gRPC connector when its switch is on). The sub-tab also has a link that opens the program when the owner has a sign-in (decision 37). During the soft launch, only selected citizens see the download of the Windows program, and the other citizens see a text that announces the program (decision 59). The UI does not name the Linux program (decision 3). SAM has no settings of the desktop companion: the owner changes them in the desktop companion (decision 23).
  4. **Action log** (the tab "Protokoll"): the action requests to the runtimes of the owner, the newest first, with the requester, the action, the hold time, the result with its reason and the time (see [Action log](#action-log)). This includes the requests that the relay refused. The tab reads the log only while it is open.
- A hover opens the popover, like the other popovers of the top bar. After an interaction in the popover (a press or a focus, for example in a form), a pointer that leaves does not close it. Then only Escape, a press outside of the popover or a press of the item closes it.
- The item of the popover, and the item "Apps" of the action bar, have a mark when the browser runtime needs a click. Thus the owner sees it also while the popover is closed. Without this mark, the item shows a green dot while a runtime of the owner is connected: the browser runtime of this browser, or a desktop companion with a valid lease of the presence.
- A control UI never has its own UI for access. When it needs an access, it opens the sharing popover with a prepared request. Examples:
  - The Log Analyzer asks the owner to select the log folder.
  - The lineup status sends an access request to a different citizen (planned, [#2288](https://github.com/simonknittel/sam/issues/2288)).
  - A control UI suggests that the owner shares a capability with the participants of an event.

## Action log

- The use case `requestGameAction` stores each action request with its result in the database (`RemoteControlProgramActionRequest`), also a request that the app or the relay service refused, or that reached no runtime: the owner, the requester and its kind (person or AI agent), the runtime, the capability and its version, the game action, the hold time, the times of the request and of the result, the result and its reason. It writes the row once, when the request completes, and never changes it (decision 65).
- It also writes one audit event for each request (`REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED`). The actor of the event is the user of the requester.
- The read use case `listActionRequests` gives the action log in pages, the newest requests first: to the owner all requests to the own runtimes, to a different citizen only the own requests to this owner.
- The deletion of the owner deletes the rows. The deletion of a requester keeps the rows without the requester.
- The sharing popover shows the action log of the owner (see [Sharing popover](#sharing-popover)). The [Game Telemetry Inspector](#game-telemetry-inspector) shows it next to the actions.
- The browser runtime keeps no log of its own.
- The desktop companion also writes a local file of the action log. This file is the record of the machine, also when the SAM deployment is compromised.

## Consumers

### Control UIs

- A control UI uses a consumer client of the app. The consumer client combines two sources: the browser runtime in the same browser, and the relay. A control UI does not know where a value comes from. Exception: the Log Analyzer shows for each entry whether SAM has it or only this browser.
- The own data of the browser runtime in the same browser needs no upload. Thus the Log Analyzer shows the own log without sharing. The data of the desktop companion reaches the browser only through the relay.
- A consumer with its own permission has its own use cases in `application`. They check the permission and call the use cases of the Remote Control Program. A consumer without its own permission calls the use cases of the Remote Control Program through its generic procedures, for example `remoteControlProgram.watchCurrentStates` (decision 24).
- A control UI shows only the data that the use cases give to the viewer (see [Effective access](#effective-access)).
- A control UI shows the age of each value, and marks a value as stale after the stale time.
- A control UI tells why the own data is missing: no runtime is online, no connector supplies the capability, or the local access layer blocks it. A viewer cannot read the announcements of other owners. Thus a control UI can tell only which grants of a different owner give data to the viewer (`listOwnersOfViewer`), not why data inside them is missing.

### Log Analyzer

The Log Analyzer is the control UI of the feed `log_entries`. It needs `logAnalyzer;read` and `remoteControlProgram;use`, also for the own log (decision 24).

- The [log file connector](#the-log-file-connector) supplies the entries.
- The local access layer tells which log entry types leave the machine. Older entries leave only on an explicit request (decision 27).
- The Log Analyzer shows the game environment and the build number of each entry as they are (decision 17, principle 15). Of the context of an entry, only these two values go to the consumers, through the reads of the app and the delivery of the relay.
- The relay use case "append feed entries" checks each line against its pattern again. The patterns are `LOG_ANALYZER_ENTRY_PATTERNS` (`packages/domain/src/logAnalyzer/`). The connector and the relay share them, and the [code conventions](../../development/code-conventions.md#patterns-of-the-log-analyzer) apply to them.
- The hash for duplicates must not depend on the version of a pattern: it uses the oldest type of a pattern chain (`supersedes`) and the raw line. Thus two runtimes with different pattern versions do not store the same line twice.
- The model `LogAnalyzerEntry` stores the feed.
- The Log Analyzer shows the entries that the viewer can read (see [Effective access](#effective-access)). The Live-Status uses only the own entries and the entries of the live window.
- An open Log Analyzer keeps the entries that it shows when they leave the live window, also without a history grant, until its next snapshot (for example after a reload or a change of the grants). The snapshot shows only the entries that the viewer can read. A periodic read gives the older entries that become visible when they leave the live window.
- The Log Analyzer derives the Live-Status from `log_entries` (principle 15).
- The overlay (Document Picture-in-Picture) is a view of the Log Analyzer.

### Lineup status

The lineup status shows the current status of the citizens in the lineup of a SAM event (`/app/events/[id]/lineup`).

- The column "Live-Status" is left of "Erforderliches Schiff", only in the lineup of an event. It shows when the Unleash flag permits the Remote Control Program and the viewer can use it (`remoteControlProgram;use` or admin mode). The lineup status has no permission of its own.
- Each position with a citizen (`EventPosition.citizenId`) and the option "Live-Status anzeigen" shows the status of this citizen from `player_status`, `location` and `game_session`. Each state needs its own grant:
  - a person icon from `vitals` and `last_life_event`. After the event "downed", it is a red injured person, and after the event "dead" a red skull, until the next spawn or respawn, or until the player leaves to the main menu. A health of 0 without such an event gives the normal person icon in red. The game has no event of a revive, thus a revived player stays "downed" until the next life event (decision 70).
  - a ship icon from `vehicle`, only while the citizen sits in a powered vehicle. The hull health, the strength of the shields and the countermeasures give its color. Only the hull makes it orange or red: weak, empty or unpowered shields (for example in NAV mode) make it yellow. A seat without the countermeasures (for example a turret) has only the hull and the shields.
  - the smallest area of the `location` next to the icons, for example `Levski`.
  - a popover with the values that help the leader of a squad or a squadron and the organizer of the event. The [Game Telemetry Inspector](#game-telemetry-inspector) shows all other values. The group "Einsatz" has the full location, the armistice zone, the shard, the FPS of the server and the tracked contract, and shows only values that exist. The group "Person" has the vitals that change the icon, the radiation, the locomotion, the role in the seat and the CrimeStat. The group "Schiff" has the display name of the vehicle (`vehicle.name`) as "Modell", the hull health ("Hull"), the strength of the shields ("Schilde", "aus" without power), the power of the weapons, the countermeasures, the fuel, the master mode, the destination of the quantum travel with the time to the arrival, and whether the ship is landed. A value of the ship that the game does not give shows as "–" without a color. The life state, a body temperature outside of the normal range, the radiation and the CrimeStat show only when they apply. A footer shows the game environment and the age of the newest state.
- In the main menu and while the game loads, the position shows only this state of the game session, in the place of the location: the last values of the universe are not stale yet. This needs a grant on `game_session`.
- The option "Live-Status anzeigen" (`EventPosition.showLiveStatus`) is on by default. It applies only to its position: the child positions do not inherit it. When it is off, the position shows no Live-Status, also no heading in the open position, for all viewers, and the client does not watch the citizen, unless a different position with the option on has the same citizen. Templates, copy and paste, duplicate and the copy of a lineup keep the option of each position.
- The colors are green, yellow, orange and red, from the best to the worst. Each value has its own limits for its color in the popover and for its effect on an icon. The worst effect gives the color of the icon. The limits of the health, the oxygen, the temperatures, the radiation and the fuel are the official limits of the SDK of the game (`fields.toml`). The other limits are our own. The radiation, the fuel and the CrimeStat have no effect on an icon. The Game MFD and the Game Telemetry Inspector use the same limits, also for values that the popover does not show, for example our own limits of the boost. All limits are in [liveStatus.ts](../../../pnpm-monorepo/apps/app/src/modules/remote-control-program/utils/liveStatus.ts).
- The values arrive in realtime through the private channel of the viewer (see [Channels](#channels)). Each value shows its age. A stale value gives grey icons and values without colors.
- The lineup status is a control UI of the states: each open lineup sends one request (the procedure `remoteControlProgram.watchCurrentStates` with the slow interval) each 60 seconds while the realtime delivery works. The intervals, the end of the access, the event of a revocation, the pause of a hidden tab and the limit for a member who leaves an event are in [Delivery to the consumers](#delivery-to-the-consumers).
- A position shows only the data that the viewer can read. Without a grant, and with a grant but without a value, the position shows a grey person icon with "Keine Live-Daten", and no ship icon. Thus the viewer cannot tell "not shared" from "no data".
- A citizen with an own position sees a suggestion to share the own status. A click opens the sharing popover with a prepared live grant: the grantee kind "Event participants" of this event, `player_status`, and the preset "until the end of the event". The citizen confirms or changes the grant. Issue [#2289](https://github.com/simonknittel/sam/issues/2289) adds the suggestion.
- The lineup status only reads. It requests no actions.

### aUEC Wallet

The aUEC Wallet (`/app/auec-wallet`) shows the history of the state `wallet_balance` of one owner, and the entries of `log_entries` that concern aUEC. It shows when the Unleash flag permits the Remote Control Program and the viewer can use it (`remoteControlProgram;use` or admin mode). The aUEC Wallet has no permission of its own. The grants decide whose data the viewer sees.

- The relay derives the balance from the frames of the gRPC connector of the desktop companion. The [log file connector](#the-log-file-connector) supplies the log entries.
- The viewer selects a citizen, a game environment and a time range. The URL keeps the selection (see [walletSearchParams.ts](../../../pnpm-monorepo/apps/app/src/modules/auec-wallet/utils/walletSearchParams.ts)).
  - The citizens are the viewer and the owners that `listOwnersOfViewer` gives for `wallet_balance`.
  - The game environments come from `listStateFieldGameEnvironments` (decision 46). The default is LIVE.
  - The time ranges are presets in the time zone Europe/Berlin, a custom range, and a zoom: a drag in the graph.
- The use cases of the consumer read the data:
  - The balance: the read of the history of the field `balance` with the game environment (see [History](#history)), with a fixed maximum of changes for the range, and again for the comparison range. Then the aUEC Wallet tells which range is not complete.
  - The log entries: the read of the feed entries with the owner, the game environment and the aUEC types (`AUEC_LOG_ENTRY_TYPES`), newest first. The list shows only uploaded entries. The entries that are only in this browser do not show.
  - The patches: the releases of the LIVE patches (see below).
- The aUEC Wallet derives all values from the raw rows (principle 15, decision 44):
  - The graph is a step line of the balance. A long series keeps the first, the last, the lowest and the highest point of each time interval, thus each peak stays.
  - The revenue is the sum of the increases. The expenses are the sum of the decreases. The profit is the revenue minus the expenses. Each change counts, also a wipe.
  - Only the changes inside the range count. The first row of a range is its starting value.
  - Each value shows its change against a comparison range directly before the range. The longer presets count calendar days or calendar months, thus a change of the daylight saving time does not move the comparison range by one hour. The rules are in [walletRanges.ts](../../../pnpm-monorepo/packages/domain/src/auecWallet/walletRanges.ts).
- The patches are not data of the Remote Control Program. The model `GamePatch` holds the releases of the LIVE patches: the version, an optional name, the time of the release and a mark for a wipe. Its use cases are in `packages/application/src/gamePatches/`. Only the MCP tools of the group "Patches" change it, with `gamePatch;manage`. Its list needs no permission. The graph shows each patch as a line, only for LIVE. The preset "Aktueller Patch" starts at the latest release. The source of the release times is the history of the [RSI status page](https://status.robertsspaceindustries.com/issues/index.json). A soft launch can be missing there. The official patch notes give the name and tell whether the patch is a wipe ("LTP Preserved": no wipe).
- The aUEC Wallet has no realtime. It reads when it opens, when the selection changes, and when the viewer presses the refresh button. It has no watch lease and no channel of Soketi.
- The access of a viewer to the data of a different owner:
  - A live grant alone gives only the live data (the last 8 hours). The selector marks such an owner with "nur die letzten 8 Stunden".
  - A history grant alone gives all data except the live data. The selector marks such an owner with "ohne die letzten 8 Stunden".
  - The log list needs a grant of the owner on `log_entries`. The aUEC Wallet does not need `logAnalyzer;read`.
- The aUEC Wallet shows a note when the Remote Control Program is off (then it reads nothing), when the viewer cannot read the balance or the log entries of the selected citizen, when there is no data, when a range has too many changes, and when a read failed. Without an own balance, a link opens the sub-tab of the desktop companion in the sharing popover. Without own log entries, a link opens the types of the game logs in the sharing popover, because each type is off by default (principle 2).
- The aUEC Wallet only reads. It requests no actions.

### Game Telemetry Inspector

The Game Telemetry Inspector (`/app/game-telemetry-inspector`) shows all states of the Game Telemetry of one citizen as they arrive, and lets the viewer request each game action. It is a plain list for the inspection of the data and the actions, not a dashboard. It has the access rule of the aUEC Wallet: it shows when the Unleash flag permits the Remote Control Program and the viewer can use it (`remoteControlProgram;use` or admin mode). It has no permission of its own. The grants decide whose data the viewer sees and whose actions the viewer requests.

- The viewer selects a citizen. The URL keeps the selection (see [inspectorSearchParams.ts](../../../pnpm-monorepo/apps/app/src/modules/game-telemetry-inspector/utils/inspectorSearchParams.ts)). The citizens are the viewer and the owners that `listGameTelemetryInspectorOwners` gives: an owner with a valid live grant on a state of the Game Telemetry, or with a valid grant for actions that names the viewer (one read of `listOwnersOfViewer`). A history grant alone does not list an owner, because the Inspector shows only live data.
- **Data:** the current value of each state (`player_status`, `wallet_balance`, `location`, `game_session`), live through the consumer client of the states (`remoteControlProgram.watchCurrentStates`, one owner at a time). The Inspector walks the value and shows each field with its JSON path, for example `vehicle.quantum_travel.state`. It knows no field: only the meanings of the raw values of the game are a map (for example `2 (SCM)`). A null part shows "Keine Daten". One line above the states shows the time of the observation, the age, the game environment and the build of the newest state: the states of one frame share them. A state shows only what differs from this line, for example an older observation or "Veraltet". The values with limits of the [lineup status](#lineup-status) (for example the health, the hull health, the countermeasures, the CrimeStat and the boost) have its colors, a stale state has none. The current states have no game version, thus the Inspector does not show it.
- **History of a value:** each value of the data opens a popover with its history (`readFieldHistory` of the tRPC router `gameTelemetryInspector`): a line or a step line for a measurement or a count, else a list of the changes, the newest first, with the meanings of the raw values. A hover opens it after a short delay, thus a move of the mouse across the table reads nothing. A click, a tap or a key press keeps it open. The viewer selects the last hour, 8 hours (the default), 24 hours or 7 days. A viewer without a history grant has only the ranges of the live window. The history contains only the game environment of the shown value. The graph shows a time without data as a gap. An empty part of a state lists all its fields, thus the history of a vehicle stays available when the player leaves it.
- **Description of a field:** the name of each field opens a popover with its official description on hover, in the data and in the raw data. The texts are the comments of the official `.proto` files, and SAM does not translate them. `buf generate` writes them into `gameTelemetryProto/descriptions.ts` with a plugin of SAM. The field sources of the newest mapping (`fieldSources` of a mapping, in a separate file such as `grpcFrameMappingV4FieldSources.ts`, thus the code of the browser has no decoder) tell the fields of the game of each field of a state, and [stateFieldDescriptions.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/stateFieldDescriptions.ts) gives their descriptions. A field without an official field has no popover.
- **Raw data:** only for the own citizen, the newest raw frame (`readOwnLatestRawFrame`) as a table of the path, the official name, the kind and the value of each field, with the time, the game environment, the build and the game version. It reads the frame again every 2 seconds while the tab is visible. The frame comes from the live lane in the memory of the relay service (`POST /internal/read-newest-live-frame`). Without a live lane, the last stored frame shows. It shows also the fields that no mapping names yet.
- **Actions:** only for the own citizen and for an owner whose grant for actions names the viewer. The actions of `GAME_ACTIONS` that the viewer can request (all for the own citizen, else the actions of the grants, decision 67) in the order of the game, grouped by their category. Each action is a button with its name of the game. A holdable action opens a popover with the hold time (1 to 10,000 ms). The self-destruct, the eject, the emergency exit and the jettison of volatile cargo ask first. A toast shows the result of each request.
- **Protokoll:** the action log of the selected citizen (`listActionRequests`): for the own citizen all requests to the own runtimes, for a different citizen only the own requests to this owner.
- A sidebar lists the sections that the page shows for the selected citizen. It has no entry for each category of the actions: a sidebar that is taller than the window takes the scrolling of the page.
- The Inspector shows a note when the Remote Control Program is off (then it reads nothing), when the viewer cannot see the selected citizen, when a read failed, and for the problems of the consumer client.

### Friend list

The friend list ("Freundesliste") is an entry of the top bar, and on a small viewport of the flyout of the mobile action bar. It shows the viewer and the citizens who share the live data of their game with the viewer, and what they do now. It has the access rule of the aUEC Wallet: `remoteControlProgram;use` or admin mode, and no permission of its own. The grants decide who is in the list.

- The list has the owners with a valid live grant for the viewer on `player_status`, `location` or `game_session` (`listOwnersOfViewer` with only the live grants). The friend list does not read `wallet_balance`, thus a grant on the balance alone does not list an owner.
- The viewer is always in the list, as the first citizen of their shard or section, and needs no grant. The consumer client of the states has a maximum of owners (`MAXIMUM_WATCHED_OWNERS`), and the viewer is one of them.
- A citizen is active ("Online") while at least one of these states is not stale. The badge of the icon shows the number of the active citizens, including the viewer. The other citizens are below them as "Offline", which also includes a citizen who plays without a runtime.
- An active citizen shows the state of the game session, the game environment, the frames per second of its server, the location, the powered vehicle or the locomotion, and the tracked contract. The active citizens are grouped by their shard, with the short name of the Log Analyzer. The citizens without a known shard are in the last group ("Ohne Shard"), and without any known shard the list has no groups. The frames per second belong to the server to which the game is connected, thus the citizens of one shard can have different values. The shard and the frames per second of the server need the setting "Game Telemetry Debug Info" of the game. A server value of 0 does not show, because the mapping also gives 0 when the game does not tell the value. In the main menu and while the game loads, only the session and the game environment show: the last values of the universe are not stale yet.
- An info button in the bottom right corner of each active citizen opens the popover of the [lineup status](#lineup-status) with all its values on hover. A press keeps it open. It reads nothing more: the list already has the three states.
- A value that the owner does not share and a value that the game does not give both show no row. Thus the viewer cannot tell them apart, like in the lineup status.
- The trigger is on each page. Thus it only reads the list with the active citizens at an interval (`friendList.listFriends`). A hidden tab, a hidden top bar and a closed flyout read nothing. The consumer client of the states (`remoteControlProgram.watchCurrentStates`) runs only while the popover is open. A watch lease on each page would send all states of all these owners to each open tab, only for the badge.
- The game gives no vehicle to a player who walks around in a ship, thus such a player shows as "Zu Fuß". The friend list does not group the players of one ship, because no field identifies the vehicle (see [Field map of 5.0](./grpc-interface.md#field-map-of-50)).

### Game MFD

The Game MFD (`/app/game-mfd`) shows the live data of the own game on dashboards that the user builds, and requests the game actions. Its group widgets also show the live data of other citizens and request their actions. [Game MFD](../game-mfd.md) tells its design, the flow of its data and its access rules.

- The own watch (`remoteControlProgram.watchCurrentStates` with the own citizen and the fast interval) has only the states of the own citizen, also on a dashboard of a different citizen. The own data and the own actions need no grant.
- The group widgets read other owners only with the grants of the viewer (decision 76):
  - The list of the candidates (`gameMfd.listGroupCandidates`) gives the owners of the friend list with the game actions of their grants for actions (one read of `listOwnersOfViewer`). A change of a grant for actions sends no event, thus the next read of the list gives the new actions.
  - The watch of the shown owners is the request of a second consumer client (`remoteControlProgram.watchCurrentStates` with the fast interval).
  - Each request of a key goes to one owner (`requestGameAction`). An ALL key sends one request for each target (see [Group widget](../game-mfd.md#group-widget)). The limits of the action requests apply to each requester and owner (see [Limits](#limits)).

### AI agents

The MCP server is stateless and has no subscriptions (see [MCP Server](../mcp-server.md)). Issue [#2293](https://github.com/simonknittel/sam/issues/2293) adds the MCP tools of the Remote Control Program.

- Read tools give only the data that the viewer can read (see [Effective access](#effective-access)). Each value has its age.
- An action tool sends a request and waits for its result (decision 62).
- The action log and the audit events record that an AI agent sent the request (decision 9).
- Data from the game can contain text of other players (for example names in the log). This text goes into the model of the client. Thus a different person can try to inject instructions into an agent. This is one more reason why the switch of the actions is off by default, and why only the citizens with a grant for actions can request them.

## Switches

| Level | Who | What | How |
| - | - | - | - |
| Organization | Admins | The Remote Control Program | One Unleash flag (`DisableRemoteControlProgram`) for the full Remote Control Program. The connectors and the capabilities have no flags of their own. The relay refuses and closes the connections of the runtimes, the consumers read no data, and the desktop companion gets no OAuth tokens (see [Resources](../mcp-server.md#resources)). |
| Organization | Admins | Who can use the Remote Control Program | The permission `remoteControlProgram;use` (decision 24) |
| Organization | Admins | Who sees the download of the desktop companion | The Unleash flag `EnableDesktopCompanionDownload` of the soft launch (decision 59) |
| Owner in SAM | Owner | Who can read the live data of a capability, who can read its older data, who can request an action | Live grants, history grants, grants for actions |
| Consumer | Admins | Who can use a consumer, for example the Log Analyzer | The permission of the consumer, if it has one. The consumer checks it (decision 24). |
| Owner on the machine | Owner | What leaves the machine, and whether the runtime applies actions | Local access layer: one switch for the game actions in the desktop companion (decision 63) |
| Code | Developers | Which connectors a runtime contains | Each connector is a separate module |
| Code | Developers | Which states the relay derives for a game version | The registry of the mappings: an entry "none" stops the states from its start version (decision 50) |

## Location in the repository

The paths of the pnpm monorepo are relative to `pnpm-monorepo/`. Update this table and [Code structure](../code-structure.md) when a location changes.

| Location | Content |
| - | - |
| `packages/domain/src/remoteControlProgram/` | The catalog of the capabilities, the values of the states (`stateValues.ts`), the protocol of the relay service, the pure rules of the grants with the live window, the rule of the header of the log files and the rule of the game version (`logFileHeader.ts`), the rule for the IP addresses and the hash of the feed entries. The mappings of the gRPC frames: the registry (`grpcFrameMappings.ts`), the contract of a mapping (`grpcFrameMapping.ts`), one file for each mapping version that is not retired (for example `grpcFrameMappingV4.ts`) with a file of its field sources (`grpcFrameMappingV4FieldSources.ts`), the code that `buf generate` writes from the official messages with their descriptions (`gameTelemetryProto/`), the enums of SAM for the values of the game (`gameTelemetryEnums.ts`), the strict check of the wire format of protobuf (`protobufWireFormat.ts`), and the decoder of a raw frame (`rawFrameFields.ts`). The patterns of the Log Analyzer are in `packages/domain/src/logAnalyzer/`. `packages/domain/game-telemetry-proto/` has the official `.proto` files of the game with their licence (decision 68). |
| `remote-control-program-definitions/` next to `pnpm-monorepo/` | The export of the shared definitions for Rust (decision 5): the JSON Schema of the protocol and the catalog, the patterns of the log file, the rule of the header of the log files with the rule of the game version, the IP rule, the values of the login of the desktop companion, and the German labels of the log entry types for the UI of the desktop companion. A script of SAM makes it, and a test makes sure that it is current (decision 32). |
| `packages/application/src/remoteControlProgram/` | The use cases of the relay. Only this module touches the tables of the Remote Control Program (decision 45). |
| `packages/application/src/logAnalyzer/`, `packages/application/src/auecWallet/`, `packages/application/src/gameTelemetryInspector/`, `packages/application/src/friendList/` and `packages/application/src/gameMfd/` | The use cases of the consumers (see [Control UIs](#control-uis)): of the Log Analyzer, of the aUEC Wallet, of the Game Telemetry Inspector, of the friend list and of the Game MFD. The lineup status has no use cases of its own. |
| `packages/domain/src/auecWallet/` | The pure rules of the aUEC Wallet: the sums, the presets with their comparison ranges, the reduction of the series and the aUEC types of the log entries. |
| `packages/remote-control-program-runtime` | The core of the browser runtime: the TypeScript connectors (only the log file connector, thus no shared base types of the connectors), the local access layer, the channel client, and their orchestration (`BrowserRuntime`) with the store of the own entries. No `next` and no `react`. |
| `apps/app/src/modules/remote-control-program/` | The parts of the browser runtime that need the browser or the app: the election of the tab with the Web Locks API, the BroadcastChannel between the tabs, the handle of the log folder and the token source. Also the consumer clients and the sharing popover. |
| `apps/app/src/modules/events/components/LineupLiveStatus/` | The lineup status: the column "Live-Status" of the lineup of an event. |
| `apps/app/src/modules/remote-control-program/components/live-status/` and `apps/app/src/modules/remote-control-program/utils/liveStatus.ts` | The popover of the live status with its texts and colors, and the limits of the values, for the lineup status, the friend list, the Game MFD and the Game Telemetry Inspector. |
| `apps/app/src/modules/auec-wallet/` and `apps/app/src/server/api/routers/auecWallet/` | The aUEC Wallet: the page, and its tRPC router `auecWallet`. |
| `apps/app/src/modules/game-telemetry-inspector/` and `apps/app/src/server/api/routers/gameTelemetryInspector/` | The Game Telemetry Inspector: the page, and its tRPC router `gameTelemetryInspector`. The list of the action log and the German texts of the results are in `apps/app/src/modules/remote-control-program/`, because the sharing popover shows them too. |
| `apps/app/src/modules/friend-list/` and `apps/app/src/server/api/routers/friendList/` | The friend list: the popover of the top bar and of the flyout of the mobile action bar, and its tRPC router `friendList`. |
| `apps/app/src/modules/game-mfd/` and `apps/app/src/server/api/routers/gameMfd/` | The Game MFD: its pages, and its tRPC router `gameMfd` (see [Game MFD](../game-mfd.md#location-in-the-repository)). |
| `packages/mcp/src/tools/remoteControlProgram/` | The MCP tools (planned, [#2293](https://github.com/simonknittel/sam/issues/2293)). |
| `apps/relay` | The relay service: a Node.js container, like `apps/collab`. |
| The repository `sam-desktop-companion` | The desktop companion (decision 32). |
| `remote-control-program-fixtures/` next to `pnpm-monorepo/` | The shared test data for the TypeScript and the Rust implementations. The repository of the desktop companion gets a copy (decision 32). |

## Operations and tests

- The relay service sends metrics (the connections, the messages, the errors, the delays, the frames that do not decode with their mapping version, and for the live lane the owners, the size of the messages, the dropped messages and the delay from the game to the publication) and traces (decision 28). It records 1 of 10 traces of the frame blocks, no traces of the live lane and of the state messages to the viewers, and all other traces. The app records 1 of 10 polling requests: the procedures that the pages call again and again in the background, and the connection tokens of the runtimes. The sampling does not apply to the errors: each error goes into the logs, and the relay service also counts it in its metrics.
- The relay service reads the Unleash flag with its own Unleash client.
- The preview deployments have no relay service (decision 29). The browser runtime then works only on the machine.
- A fake gRPC server replays recorded frames. Thus the tests of the gRPC connector need no game. The tests of the mappings use the [shared test data](../../../remote-control-program-fixtures/README.md#grpc-frames).
- The Playwright stack contains the relay service, Soketi and TimescaleDB.

## Risks

- CIG can change or remove the gRPC interface with each build, also the telemetry and the triggerable actions (see [The gRPC interface of the game client](./grpc-interface.md)).
- A new build uses the newest mapping until the owner of SAM adds a new one (decisions 49 and 50). When the build changes the fields, the relay derives wrong values or none. The metric of the frames that do not decode shows a frame that the mapping cannot read, but not a field that changed its meaning. An entry "none" in the registry stops the states of such a build.
- All fields of the frames leave the machine and stay in SAM permanently, also the fields with high sensitivity and the fields whose meaning is unknown (decision 47). A compromised SAM deployment can derive any value from them (decision 48).
- When the actions of the Game Telemetry are on, each program with the passphrase can trigger each listed game action, also `v_self_destruct` (see [TriggerGameAction](./grpc-interface.md#triggergameaction)). The Remote Control Program cannot prevent this. It must not make it larger: it accepts only actions from the catalog.
- The history and the raw frames keep personal data permanently, for example the location, the vitals and the wallet balance. The owner cannot delete it (decision 12), and a history grant gives all older data of its capabilities at once, also the data from before the grant (decision 31). A request for deletion under data protection law (for example Article 17 of the GDPR) is a manual task.
- The history can become large. In our recordings of 5.0, one hour of the game gives approximately 12,000 rows of the field history without the debug info, and 1.3 MB of raw frames. TimescaleDB compresses the rows one day after the end of their chunk of 7 days (see [History](#history)).
- The relay service is one more service to operate. While it is not available, no runtime can upload data, and no action can reach a runtime. The runtimes must connect again automatically.

## Decisions

The numbers of the decisions do not change. A removed decision leaves a gap.

- **1. Name.** The working title is "Remote Control Program". The code can use it, for example `remoteControlProgram` and `remote_control_program`.
- **2. Rust for the desktop companion.** It uses little memory and processor time while the game runs. It has a mature native gRPC client. It builds one executable file for each operating system, without a separate runtime. Result: the log file connector and the catalog need one definition for TypeScript and Rust (principle 11, decision 5).
- **3. Windows and Linux for the desktop companion.** The Linux program is experimental, because nobody in the project can test it. The continuous integration builds and tests it, and its release has a note that the project does not test it. The only Linux file of a release is the AppImage (`sam-desktop-companion-x86_64.AppImage`). It contains no system libraries. The UI of SAM names and offers only the Windows program: a citizen who asks for the Linux program gets the link of the download from the owner. Result: the releases, the updates and the tray icon must work on both operating systems.
- **4. Admin mode does not bypass the grants.** The data is personal, and admin mode is a concept of SAM, not of the owner (the same reason as in [Embedded App Authentication](../embedded-app-authentication.md#permissions)). Admin mode replaces only the permissions of SAM (decision 24): `remoteControlProgram;use` and the permissions of the consumers, like in the rest of SAM. It never replaces a live grant or a history grant. Thus an admin in admin mode can use the Remote Control Program, and has the access of a grant to "Everyone". A grant to a role or a citizen needs the role or the citizen. Without a grant, an admin reads only the own data. An admin who assumes a user gets no access.
- **5. Shared definitions for Rust:**
  - Zod is the source of the catalog and of the protocol. The build exports JSON Schema (`z.toJSONSchema()` of Zod 4) and the values (for example the versions, the close codes and the limits). The Rust types are hand-written, and the shared protocol examples test them. The Rust program reads the values from the export at build time.
  - The build exports the source and the flags of each pattern of the log file. The values of the patterns do not change (see [Patterns of the Log Analyzer](../../development/code-conventions.md#patterns-of-the-log-analyzer)).
  - Rust uses a regular expression engine with lookahead (for example `fancy-regex`), because 24 of the 57 patterns use `(?!…)`. The standard `regex` crate does not support lookahead.
  - The two engines differ in details. Examples: in Rust, `\d` and `\w` also match Unicode characters, and in JavaScript only ASCII characters. `.` matches `\r` in Rust, but not in JavaScript, and `Game.log` has mixed line ends. The shared test data finds such differences (see [Shared test data](../../../remote-control-program-fixtures/README.md)).
- **6. The log file connector of the desktop companion only uploads.** The desktop companion shows no data of the game: the control UIs in SAM show it (see [Desktop companion](#desktop-companion)). Result: the Rust implementation contains all patterns of the log file (decision 5).
- **7. TimescaleDB for the history of the states.** The history is time-stamped rows that the relay only appends, and the queries select time ranges. TimescaleDB gives tables that it splits by time (hypertables) and compression for this. Results: the rows are never changed, the history tables are Prisma models that SQL migrations make hypertables (see [History](#history)), and each environment needs the extension: the local Docker Compose stack, the Playwright stack, develop and production (see decision 13). The other tables of SAM are normal tables: they are small, and TimescaleDB gives no advantage for them.
- **8. Validity period of a live grant.** While a live grant is valid, it gives access to the live data of its validity period. The owner can set a start time in the past, a maximum of 8 hours before the creation, because the older data belongs to the history grants (decision 30). The use case refuses an earlier start. A history grant has no validity period (decision 31).
- **9. AI agents.** An AI agent acts as the citizen who connected it. A grant to a citizen also applies to the AI agents of this citizen, for `read`, `read_history` and `request`. No layer has a separate setting for AI agents.
- **10. No finer grants for feeds.** A grant always covers a full capability. The filter of a feed exists only in the local access layer. Exception: a grant for actions names its game actions (decision 67). When a finer split becomes necessary, the catalog splits the feed into more capabilities.
- **11. Identity in the game.** The connector reports the in-game handle, and the consumers show a note when it is different from the handle of the owner in SAM (planned, [#2301](https://github.com/simonknittel/sam/issues/2301)). The Remote Control Program does not block the data.
- **12. No deletion and no withdrawal of the history.** The owner cannot delete or withdraw the own history and the own feed entries. The owner decides with the history grants who reads the older data (decision 31).
- **13. PostgreSQL with TimescaleDB.** The databases of SAM run on a PostgreSQL server with the extension TimescaleDB (see [Test and Production](../../development/setup-test-and-production.md#1-set-up-a-postgresql-database)). Thus SAM has one database and one Prisma data source. Results:
  - The image contains the community edition of TimescaleDB, because the Apache 2 edition has no compression and no continuous aggregates. The image and its settings are in [compose.yml](../../../compose.yml).
  - A dump and a restore of a database with hypertables need more steps (see [Mirror the database](../../development/mirror-database.md)).
- **14. Realtime transport.**
  - Up and down: a relay service outside of the Next.js app and Vercel, like `sam-collab`. Each runtime keeps one WebSocket connection open to it. The connection carries the uploads, the action requests and the action results. The app on Vercel cannot keep such connections open, and an HTTPS request for each update would cost much.
  - Out: Soketi, with one private channel for each viewer. The relay checks the grants for each message. Thus an expired or revoked grant stops the data immediately (principle 5). With one channel for each owner, Soketi would check the access only at the subscription, and it cannot remove one subscription.
  - Results: the relay service is a host with its own application context (see [Relay](#relay)). Each runtime connects with a short-lived connection token of the app: the browser runtime gets it with its session, and the desktop companion with its OAuth access token. The connection token is an ES256 token of SAM, thus the relay service verifies it with the public key of SAM (see [Embedded App Authentication](../embedded-app-authentication.md)). The relay service also checks the revocations and the bans (see [Connection and tokens](#connection-and-tokens)). The deployment follows `sam-collab`: an image from the continuous integration.
- **15. The relay service and `sam-collab` are separate services.** Both keep WebSocket connections in both directions, but the similarity ends at the transport:
  - Different protocols: Hocuspocus owns the WebSocket server of `sam-collab` and speaks the Yjs protocol of the wiki documents. The relay service speaks its own protocol with the runtimes, also with the Rust program.
  - Different load: the relay service gets small messages from each online player all the time, and writes the history. `sam-collab` has few editors at the same time.
  - Separate failures and releases: an error or an overload in the relay service does not stop the wiki editor. The relay service can change without a restart of the wiki editor.
  - Different positions in the architecture: the relay service calls the use cases of `application`, and `sam-collab` uses Prisma directly. The relay service verifies ES256 tokens, and `sam-collab` verifies HS256 tokens with a shared secret.
  - The common parts (the deployment pattern, the check of the tokens, the logging) are shared through packages, not through one process.
- **16. The grantee kind "Event participants" includes the managers and the organizer of the event.** The managers (the citizens and the roles of the Manage grants of the event) and the organizer (the [owner of the event](../item-access.md#owner)) lead the lineup, but they are not always participants. They need the lineup status most, and the owner sees them on the event before the grant.
- **17. Each connector finds the game build itself.** A connector does not take data from a different connector (principle 14). Thus each connector finds the game environment (for example `LIVE`, `PTU` or `TECH-PREVIEW`, the "Game Environment" of the RSI Launcher) and the build number of its values from its own interface:
  - The log file connector reads both from the header of each log file: the name of the folder before `Bin64\StarCitizen.exe` in the line `Executable:`, and the number in `Build(…)` of the line `BackupNameAttachment=` (line 1). The connector gives both values to each entry of the same file, also to the entries of a backup in `logbackups/`. Only the name of the folder leaves the machine, never the path: the path can contain the name of the user. The limit of the header and the patterns are shared definitions (principle 11, see [logFileHeader.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/logFileHeader.ts)).
  - The gRPC interface gives no game environment and no build number (see [Game build](./grpc-interface.md#game-build)). The gRPC connector takes both from the environment folder of the running game (decision 39): the name of the folder, and `RequestedP4ChangeNum` of its `build_manifest.id`. The rule of the header checks both values. It also takes the game version from `Version` of the same file. The relay selects the mapping with it (decision 49). The rule of the game version (`game_version` in `log-file-header.json` of the shared definitions) checks it.

  A value that the interface does not give, or that is not valid, is empty. The stored entries of `log_entries` version 1 have no values. Each consumer decides how it treats an empty value. Result: a statistic can tell the game builds apart, and can exclude a test environment such as PTU.
- **18. The browser runtime runs on all SAM pages.** Thus the sharing continues when the owner opens a different page. The details are in [Browser runtime](#browser-runtime).
- **19. The action log is in the database.** Thus it also contains the requests that never reached a runtime. The details are in [Action log](#action-log).
- **20. The desktop companion is a portable program.** It needs no installation: a portable `.exe` for Windows and an AppImage for Linux work from each folder. The program does these things itself:
  - the start with the operating system (an entry in the autostart of the user),
  - the updates (the program replaces its own file),
  - the login (the loopback redirect of OAuth needs no registration),
  - the app identity (AppUserModelID) for the notifications of Windows (an entry of the user in the registry). The program shows a notification only without an answer, for example the first time that it runs in the background.

  The actions have no question for each request (decision 63), thus they need no window and no notification. A question in a notification of Windows would need a registered handler for the click, which an installation normally makes. Add an installer only when a need appears.
- **21. Consumers derive, connectors upload raw values** (principle 15). Derived values are specific to a consumer. Thus the connectors stay small, and the Rust connector needs no second implementation of a derivation. A derivation that more than one consumer needs goes into `domain` as a shared helper. The mappings of the relay (decision 49) are not such a derivation: they decode the frames into the fields of the states, as the interface gives them.
- **22. No IP addresses leave the machine.** The log file connector replaces each IP address in a raw line with a fixed marker before the upload. The marker keeps the server check of the patterns valid, because no pattern captures an IP address in a named group. The rule for the marker is a part of the shared definitions (decision 5), thus TypeScript and Rust give the same line and the same hash. The relay refuses a line that contains an IP address.
- **23. SAM does not control the runtimes.** No "Stop all" and no emergency stop: SAM does not start, stop or configure a runtime, and stores no stop. The owner does this where the runtime runs. From SAM, the owner can revoke a grant, which ends its access at once, and can end the session of a different device in the account: its runtime then gets no new token. The switches of the organization (see [Switches](#switches)) are not a control of a single runtime: they turn off the full Remote Control Program for everyone. The action requests are not a control of the runtime: its local access layer decides on each request.
- **24. Permissions.** One permission for the use of the Remote Control Program: `remoteControlProgram;use`. An owner needs it to connect a runtime, and a viewer needs it to read or to request. The use cases of the Remote Control Program check it. Each consumer can have its own permission for what it shows (for example `logAnalyzer;read` for the Log Analyzer). Only a consumer with its own permission gets its own use cases in `application`. They check the permission, also at each renewal of a watch lease, and then call the use cases of the Remote Control Program. The other consumers (for example the lineup status, the friend list, the Game Telemetry Inspector and the Game MFD) call the use cases of the Remote Control Program directly, for example `watchCurrentStates`. The Remote Control Program does not check the permissions of the consumers, and does not know which consumers use a capability. Reason: a new consumer does not change the Remote Control Program (principle 1). The Log Analyzer needs both permissions, also for the own log on the machine. The lineup status has no permission of its own.
- **25. No code signing certificate for Windows.** The releases have no certificate for the code signing of Windows, thus Windows shows a warning at the first start, and a browser can warn at the download. Neither SAM nor the desktop companion tells the users how to get past these warnings: instructions to ignore a security warning are a typical method of malware. The [README of the desktop companion](https://github.com/simonknittel/sam-desktop-companion#check-the-download) tells how to check the SHA-256 of the download.
- **26. No location in the lineup status.** The gRPC interface of LIVE 4.10.3 supplied no location, and a location from `log_entries` would need a grant for all uploaded log entries (decision 10). The state `location` of 5.0 (decision 61) is not a part of the lineup status. See [#2298](https://github.com/simonknittel/sam/issues/2298).
- **27. Only live feed entries leave the machine automatically.** A runtime uploads a feed entry automatically only when it reads the entry live: while it runs, the rule is on and the runtime is not stopped. Older entries leave only on an explicit request of the owner with a confirmation. Shared entries cannot be deleted (decision 12), thus the owner decides on each older entry. The details are in [Local access layer](#local-access-layer).
- **28. Telemetry of the relay service.** OpenTelemetry metrics and traces. The logs go to the output of the container. The alerts are set up in Grafana, outside of this repository.
- **29. Environments of the relay service.** Production and the local stack (Docker Compose and the Playwright stack). The relay service must run fully with the rest of the local stack. The preview deployments have no relay service.
- **30. Two kinds of grants, by the age of the data.** The time of the observation of a value or an entry decides which grants apply to it. Live grants decide on the live data (decision 8), and history grants decide on the older data (decision 31). One kind never gives the data of the other kind. The owner always reads all own data. Each read and each delivery applies the rule with the current live window. Thus data that leaves the live window disappears for a viewer with only a live grant, and appears for a viewer with only a history grant. Both kinds are a `ShareGrant`: the operation `read` makes a live grant, and `read_history` a history grant. Thus both kinds use one model for the grantees, the revocation and the audit events. Reason: the owner decides who reads the own data, also after the upload.
- **31. The live window and the history grants.** The live window is 8 hours, from the time of the relay (see [Time](#time)). It is one value for all capabilities, and the owner cannot change it. Without a history grant, only the owner reads the older data. A history grant has no validity period: it is valid from its creation until the owner revokes it. It gives all older data of its capabilities, also the data from before the grant. Each read checks the history grants again. Thus a revocation hides the older data at once, and a new history grant shows it at once.
- **32. A separate repository for the desktop companion.** One repository for each ecosystem: Rust has its own tools, its own continuous integration and its own releases. The repository `sam-desktop-companion` is public. SAM is the source of the shared definitions and of the shared test data (principle 11):
  - A script of SAM exports the shared definitions into `remote-control-program-definitions/`. A test makes sure that the export is current.
  - A scheduled workflow of the repository of the desktop companion copies the export and the shared test data from the latest release tag of SAM. When they changed, it opens a pull request.
  - Reason for the release tag: production runs these definitions. The relay service accepts only the protocol versions from its minimum version to its current version (decision 41), and only the current version of each capability (see [Protocol](#protocol)). Thus a copy that is newer or older than production can fail.
  - Result: a change on both sides (for example a new protocol version) needs a pull request in SAM first, and one in the repository of the desktop companion after the release of SAM.
- **33. GPUI for the UI of the desktop companion,** with the components of GPUI Kit. Reasons: the repository contains only Rust (no web frontend), and the program uses little memory next to the game. Results:
  - The API of GPUI changes often. The project pins exact versions and upgrades them on purpose.
  - A Windows build needs Windows: the shaders of GPUI compile with `fxc.exe` of the Windows SDK. A build in WSL2 cannot make the Windows program.
  - GPUI has no tray icon. A separate crate supplies it.
  - While the program is only in the tray, it closes its window and stops rendering. An open window of GPUI uses processor time at each frame of the display.
- **34. The own entry keys through the protocol.** The desktop companion has no session of the app. Thus the protocol has a request for the keys of the own feed entries in a time window (see `findOwnFeedEntryKeys`). A runtime needs them for the count of older entries. Both runtimes get the keys through the protocol.
- **35. Only the desktop companion of SAM gets the resource of the Remote Control Program.** The authorization server issues tokens for this resource only to the client id of the desktop companion. Thus a different OAuth client (for example an MCP client) cannot act as a runtime. The authorization server knows the Client ID Metadata Document of the desktop companion and does not fetch it. Admin mode is always off for the desktop companion: an admin needs `remoteControlProgram;use`.
- **36. The refresh token of the desktop companion is in the credential store of the operating system:** the Windows Credential Manager, or the Secret Service on Linux. Without a credential store, the program keeps the token only in memory, and the owner logs in again at each start.
- **37. A URL scheme opens the desktop companion.** The program registers the scheme `sam-desktop-companion` for the user of the operating system at each start, like its entry in the autostart, because a portable program can move. The scheme and the URL are a part of the catalog (principle 11). A link to `sam-desktop-companion://open` in the sharing popover starts the program, or the copy that runs opens its window. Each website can open such a link, thus a URL of the scheme only shows the window and never carries data or a command. Thus SAM cannot start, stop or configure a runtime through the link (decision 23). A browser cannot tell whether the program is on the computer, thus the link shows only when the owner has a sign-in of the desktop companion.
- **38. Reproducible builds of the desktop companion.** Each person with the code of the repository of the desktop companion and the value of `SAM_DEFAULT_BASE_URL` can build a byte-for-byte identical program, and the repository documents how. This applies to the Windows program, the Linux program and the AppImage. Reason: without a code signing certificate (decision 25), the owner can only trust the published program when other people can build the same file. Results:
  - The versions of Rust, of the MSVC toolset and of the Windows SDK are pinned in the repository. A different version gives a different file.
  - The Linux build runs in a container image that is pinned by its digest, with the system packages from a fixed date of snapshot.debian.org. The tools of the AppImage are pinned by their version and their SHA-256.
  - One build script for each platform sets the path remapping and the options of the linker that remove the paths and the times of the build machine. The workflows Reproducibility and Release use these scripts, and the continuous integration uses the Windows script.
  - Each release publishes the SHA-256 of each program file and a build manifest for each platform with the versions and the SHA-256 of the address, not the address itself. The workflow Reproducibility (a manual start) and the release workflow build each platform twice in different folders and compare the files.
- **39. The gRPC connector finds the game from the newest `Game.log`.** The desktop companion does not detect the process of the game client. Before each try to connect, the gRPC connector takes the environment folder of the Star Citizen folder whose `Game.log` changed last, because the game writes this file while it runs. It reads only the time of the file, not its content (principle 14). This folder gives the port (from its `USER.cfg`, else 2942), the game environment, the build number and the game version (decision 17). Results:
  - The owner can play LIVE and the PTU with the same port.
  - Without a readable Star Citizen folder, the connector tries the port 2942, and the game environment, the build number and the game version stay empty. The connector uploads the frames without these values (decision 51).
  - Without a detection of the process, the connector tries to connect in a cycle (see [Requirements for the gRPC connector](./grpc-interface.md#requirements-for-the-grpc-connector)).
- **40. A state contains only the fields whose meaning is known.** The official schema or the recordings tell the meaning (decision 68). A mapping gives a state only these fields (decision 49). The other fields of the gRPC interface stay in the raw frames (decision 52), and a new version of a capability can add them (principle 10). Reason: the owner shares a capability with the grants, and must know what a grantee reads. Nobody can approve a field whose meaning is unknown, and nobody can decide if it is sensitive. This is not a filter on the machine: the gRPC connector uploads all fields (decision 47). The names keep the entity ids of the game, as the interface gives them (principle 15). Since version 2, `player_status` gives the names as the interface gives them: the display name (`vehicle.name`, for example `RSI Apollo Medivac`) and the class name of the vehicle without an entity id, and the seat name and the names of the weapons with their entity ids (see the [field map of 5.0](./grpc-interface.md#field-map-of-50)). Version 1 gave the name of the vehicle with the entity id of the vehicle, which identified the vehicle. Thus a consumer could find the players in the same vehicle. The later versions have no name with the entity id of the vehicle.
- **41. The relay service accepts the protocol versions of the supported releases of the desktop companion.** The minimum version is the protocol version of the oldest supported release of the desktop companion, and the current version is the protocol version of SAM (see [Protocol](#protocol)). A new protocol version does not change the minimum version, thus the published programs continue to connect. The minimum version goes up only on purpose: then the older programs get `update_necessary` and look for their update (decision 58). The browser runtime always sends the current version, because SAM supplies its code. Reason: the owner installs an update of the desktop companion only after a confirmation (decision 20), thus a release of SAM must not stop a published program.
- **42. One history table for all states, with one row for each change of a field.** A row has the path of the field and its value, and refers to its period for the context (see [History](#history)). Reasons: most fields change seldom, thus a row for each change has every change and needs less space than a row with all fields at a fixed interval. A new field of a new version needs no new column. The relay cannot check the type of a value with the database: `STATE_FIELD_DEFINITIONS` defines the fields, and a test compares it with the schemas of the states.
- **43. A new version of a capability keeps the switch of the local access layer.** The owner turns on a capability, not a version. A switch that turns off at each new version is bad for the user experience. Thus a new version that adds a field uploads the field without a new question. For the gRPC connector, the switch covers the connector: the frames leave the machine with all fields (decision 47), and a new mapping or a new version of a capability changes only what the relay derives. The notes of each release of the desktop companion name the new fields of `log_entries`.
- **44. The Remote Control Program gives raw data.** The read use cases give the stored rows as they are. They do not aggregate or derive data. Each read gives a fixed maximum of rows. The consumer aggregates and derives (principle 15). Thus the grants apply to each row. A filter or a selection of a read (for example the owners, the types, the game environment or the rows for a graph, see [History](#history)) only selects rows.
- **45. Only the module of the Remote Control Program touches its tables.** Only the use cases in `packages/application/src/remoteControlProgram/` read and write the tables of the Remote Control Program, for example the grants, the feed entries (`LogAnalyzerEntry`), the states, their history and the raw frames. An automated boundary test in `application` refuses a Prisma call on these models in a different module. The description of the access (`listOwnersOfViewer`) does not give access: each read filters the rows in its query. Reason: no consumer reads the data around the grants (principle 6).
- **46. A read describes the game environments of the history.** The read use case `listStateFieldGameEnvironments` gives the distinct game environments of the history of one field of one owner. It applies the same access checks and visible time ranges as the read of the history, and gives only the game environments of the rows that the viewer can read. Null is the rows without a game environment. It gives no values. Like `listOwnersOfViewer`, it describes the data and does not give access: each read filters the rows in its query (decision 45). A consumer uses it for the options of a selection of the game environment. Reason: without it, a consumer must read the full history to find the game environments.
- **47. The gRPC connector is a pass-through.** The desktop companion uploads the frames of the gRPC interface without a change. It contains no definitions of the messages, no mapping and no rules for each state. Its local access layer has one switch for the gRPC connector: upload all frames or none. The switch is off by default, like all rules of the desktop companion (principle 2). Reason: the fields of the interface can change with each build (see [Risks](#risks)), and SAM can add a mapping for a new build without a new release of the desktop companion. The owner accepts that all fields leave the machine: also the fields with high sensitivity (for example the wallet balance) and the fields whose meaning is unknown. Thus the gRPC connector has no field filter on the machine, and decision 40 applies only to the states.
- **48. SAM decides the content of the states.** The mappings of the fields, their rules, the capabilities and the grants are only in SAM and the relay. For the gRPC connector, the local access layer of the desktop companion decides only "on" or "off". The owner accepts the risk of a compromised SAM deployment for the states: such a deployment can derive each value from the frames. The [desktop companion](#desktop-companion) tells what its local access layer protects.
- **49. Versioned field mappings with inheritance by game version.** Each mapping has a start version. A build uses the newest mapping whose start version is not higher than its game version. The game environment is not a part of the selection. Thus a newer build (LIVE, PTU or a different game environment) uses the newest mapping until the owner of SAM adds a new one, and a mapping from the recordings of a PTU applies to LIVE when LIVE gets its start version. Reason: a new build can come to LIVE before anybody can record it, for example when the gRPC server of its PTU is off. A mapping uses the official schema of CIG (decision 68) and our own recordings. No mapping uses community definitions of the gRPC interface. The rules are in [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames).
- **50. No block of untested versions.** A build without a mapping of its own uses the newest mapping (decision 49). The registry of the mappings supports an entry "none": the relay derives no states from its start version. It is a kill switch for a build that breaks the mapping.
- **51. A frame without a game version leaves the machine.** Without a readable Star Citizen folder, or with a `build_manifest.id` that is missing or not valid, the desktop companion uploads the frames without a game version. The relay stores them as raw frames and derives no states.
- **52. The relay stores all raw frames permanently.** It stores each frame that the gRPC connector uploads (see [History](#history)). Reason: the raw frames are the original data. They keep the fields that no state contains (decision 40), and each event of one frame. A fix of a mapping can derive the history again from them (see [#2300](https://github.com/simonknittel/sam/issues/2300)).
- **53. One state for the player and the ship.** `player_status` (label "Spieler- und Schiffsstatus") contains the vitals of the player and the vehicle, since version 2 also the weapons and the tracked contract (decision 61), and since version 3 the last life event (decision 70). `wallet_balance` is a separate state. Reason: the lineup status shows the person and the ship from one value, and the owner shares one state for it.
- **56. The relay makes the values of the capabilities.** No runtime uploads a value or a version of a state. Thus all values of a state have the current capability version when the relay derives them, and the relay needs no rule for older capability versions from the runtimes. The consumers decide how they treat the stored values of older capability versions and of different game environments (principle 15).
- **57. A signed release manifest for each release of the desktop companion.** Each release has one release manifest (`release-manifest.json`) with the version, and the size and the SHA-256 of each program file, and a signature of minisign (Ed25519). The private key is a secret of a protected GitHub environment of the repository of the desktop companion: only the release workflow on `main` gets it, and only after the approval of the owner. The SAM deployment never gets it. The program contains a list of public keys, thus a later release can add a new key before the old key stops. The program refuses a manifest without a valid signature, and a version that is not higher than its own version. Thus nobody can push an older signed release as an update. It then verifies the size and the SHA-256 of the downloaded file. The other checks of the manifest and the change of a key are in [Updates](https://github.com/simonknittel/sam-desktop-companion/blob/main/docs/updates.md) of the desktop companion. Reason: without a code signing certificate (decision 25), this signature makes sure that neither a compromised SAM deployment nor a changed file of a release can deliver a changed program (see [Desktop companion](#desktop-companion)).
- **58. The desktop companion looks for updates at each start, every 6 hours while it runs, and after `update_necessary`.** The source is the newest published release of the repository of the desktop companion on GitHub, not SAM (decision 57). The times, the address of the release files and the errors are in [Checks](https://github.com/simonknittel/sam-desktop-companion/blob/main/docs/updates.md#checks) of the desktop companion. Reason: the program can run in the tray for days, and the owner gets the offer of a new release without a restart.
- **59. Soft launch of the download in SAM.** The Unleash flag `EnableDesktopCompanionDownload` (with user ids as targets) shows the download of the Windows program and the label "Aktuell in Beta" in the sub-tab "Desktop Companion" of the sharing popover. The query of the sharing popover evaluates the flag with the user of the request and gives only the result to the client. Without the flag, the sub-tab shows the text that announces the program, after the data of the server is there (thus this text never flashes before the download). The download link is a constant address of the newest release, thus SAM needs no change for a new release. The matrix of the start tab keeps its beta labels, and the changelog gets no entry. Reason: a few selected citizens test the first releases and the update function before all citizens see the download. The official launch removes the flag in a follow-up issue.
- **60. The owner turns on Game Telemetry in the game.** The owner turns on Game Telemetry in the settings of the game and gives the desktop companion the passphrase (see [Enable Game Telemetry](./grpc-interface.md#enable-game-telemetry)). The desktop companion only reads `USER.cfg` (for the port). It does not change `USER.cfg` any more.
- **61. The grouping of the data of 5.0.** The owner decided on 2026-12-18: the new data of the Game Telemetry of 5.0 goes into `player_status` (version 2: the handle and the operator mode in `vitals`, the manufacturer, the landing, the doors, the master mode, the shields, the hull health, the flight settings and the quantum travel in `vehicle`, and the new parts `weapons` and `tracked_contract`), except the location and the state of the game. They are the new states `location` (high sensitivity) and `game_session`. Each state is one unit: one grant shares the full state, and each state has its own history table (decision 42). Results: a grant of `player_status` also gives the new fields of version 2, and the owner shares the location and the state of the game with their own grants. The fields that are not clear stay out of all states (decision 40).
- **62. A synchronous endpoint for the action requests.** The internal endpoint `request_action` of the relay service waits for the result of the runtime and answers the app with it. It does not answer at once with the id of the request, and the result does not go through Soketi. Reasons:
  - The use case writes the action log and the audit event in one place, once, with the final result.
  - The requester needs no subscription. The MCP server has no subscriptions (see [AI agents](#ai-agents)), and gets the result in the same call.
  - A request takes a maximum of the time to live and 2 seconds (`ACTION_RESULT_WAIT_MILLISECONDS`), thus the wait is short.

  Results: the request of the app to the relay service stays open for up to approximately 12 seconds, thus the proxy in front of the relay service and the function of the app must allow it. The relay service keeps the waiting requests in its memory: a restart answers them with `expired`.
- **63. One switch for the actions in the desktop companion** (decision of the owner on 2026-12-18). The local access layer of the desktop companion has one switch for the capability `game_actions`: on or off, off by default (principle 2). The switch applies to all game actions and to all requesters: the owner and the citizens with a grant. It has no rule for each game action and no question for each request ("ask each time"). Reason: one switch is easy to understand, and the owner decides with the grants for actions who can request them, and can revoke a grant at once. Result: `action_rules` of the announcement has one rule for each action capability.
- **64. All game actions** (decision of the owner on 2026-12-18). The capability `game_actions` contains all game actions of the gRPC interface (decision 71), also `v_self_destruct`, `v_eject`, the emergency exit and the jettison of volatile cargo. Reason: the users can try each action of the game in SAM. The risk: a citizen with a grant for actions can destroy the ship of the owner. Thus the switch of the actions is off by default, only the owner and the citizens with a grant for actions can request them, a grant for actions names its actions (decision 67), and the action log records each request.
- **65. A late action result does not change the action log.** The use case writes each row of the action log once, when the request completes (decision 62). The relay service ignores a result after the end of the wait: a metric counts it, and a log with a rate limit records it. Reason: the requester got its answer already, and the rows never change. Result: an action that the game applied after the end of the wait stays `expired` in the action log. This replaces the earlier plan that a late result replaces an `expired`.
- **66. The relay keeps the details of the tracked contract in its memory.** The game sends the details of a tracked contract once for each revision of them (see [Field mappings of the gRPC frames](#field-mappings-of-the-grpc-frames)). The relay service keeps the last details of each runtime in its memory and gives them to the next frames of the runtime with a tracked contract without details. The relay service runs as one instance, like the memory of the upload times. Limits: the memory is empty after a restart of the relay service, a gap in the frames forgets the details, and a frame with the details that the relay does not derive (for example in a block without a game version) loses them. Then `tracked_contract` stays empty until the game sends the details again: with the next revision (for example a new objective), or after a new connection of the desktop companion to the game. Reason: the details are a part of the frames, not a value that the database can give again. The current state of the runtime could give the details of a different contract after a gap.
- **67. Action grants name the actions** (decision of the owner on 2026-12-18). A grant for actions names the game actions that the grantee can request (`actionNames` of `ShareGrant`): at least one, each once. The form in the sharing popover has a checkbox for each action, for each category of the game and for all actions, and no action is selected at the start (principle 2). The valid grants of an owner that name a viewer give their actions together, and the owner requests all own actions without a grant. A request of an action that no valid grant names gets `refused` with `no_valid_grant`, and the action log records it. Reason: the owner can give a citizen harmless actions, for example the lights, without the self-destruct (decision 64). Results:
  - A grant for actions is the exception of decision 10: the grants of the states and the feeds still cover a full capability. The capability `game_actions` keeps all game actions (decision 64), and the local access layer keeps one switch for all of them (decision 63).
  - A name of a game action is text, like the capabilities. An unknown name gives no access.
  - A grant for actions from before the change keeps all actions (the migration `share_grant_action_names`). Production had no such grant.
  - The audit event `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5` records the actions of a new grant.
- **68. The official `.proto` files are a reference in the repository** (decision of the owner on 2026-12-18). The folder [game-telemetry-proto/](../../../pnpm-monorepo/packages/domain/game-telemetry-proto/README.md) has unchanged copies of the `.proto` files of the official SDK (`cig-oss/starcitizen-sdk`) with the licence and the notices of CIG. SAM does not use the code of the SDK, because the SDK is only for Rust. SAM generates TypeScript code from the copies with `protoc-gen-es` (`pnpm run generate` in `packages/domain`), and a test fails when the generated code is not the output of the current copies. Reasons:
  - The names, the meanings and the units come from CIG, not from a guess.
  - A new tag of the SDK shows as a difference of the copies. After the next generation, the type check and the tests tell which parts of the mapping need a change.
  - The mapping stays in SAM (decision 48). Thus a new version of the game needs no new release of the desktop companion for the states.

  The owner decided that the licence (Star Citizen Developer Terms) permits this use, after a statement of a CIG developer on Spectrum: each user decides with the own grants who gets the data. On 2026-12-21, the owner decided that the licence also permits the generated code, a compiled form of the copies, with the notice and the changes in [gameTelemetryProto/README.md](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/gameTelemetryProto/README.md).
- **69. `player_status` version 3 and mapping version 3 follow the official schema.** The official schema corrected guesses of version 2. Examples: the field of the sticky throttle is the cruise control, the UI scale of the weapons is the magnified UI, and the operator mode 4 is the turret, not the missiles. Version 3 also tells "the game gives no value" (null) from 0, for example for the hull health and the shields. A released version does not change (principle 10), thus the corrections are a new version. `location`, `game_session` and `wallet_balance` keep version 1, because their fields had the correct meaning. Results: the relay derives only version 3 (decision 56), and the current states of version 2 show again after the next frame of the runtime. The history keeps the rows of version 2.
- **70. The relay keeps the last life event** (decision of the owner on 2026-12-18). The game sends the spawn, the death, the respawn and the downing of the player only as events in one frame, and it has no continuous state of them. The relay keeps the last one of each runtime with its time in `last_life_event` of `player_status`. A frame without the part of the player (the main menu, or a game that loads) clears it: in our recording, the game gives no spawn event when the player joins a server, thus a player who left the game while dead would stay dead in the next session. After a restart of the relay service, the relay reads it from the current state of the runtime, when the observation of this state is not older than 11 minutes. Limits:
  - The game has no event of a revive by a medic. Thus a revived player stays "downed" until the next life event. SAM cannot see the revive.
  - A frame that does not reach the relay loses its event, for example a frame without a connection to the relay for longer than the buffer of the gRPC connector.
  - A health of 0 without an event is not a death.
- **71. The list of the game actions is data of SAM, not a part of the capability.** `GAME_ACTIONS` has the 193 actions of the official SDK, with the push-to-talk actions `foip_pushtotalk` and `foip_pushtotalk_proximity`. A new action needs no new version of `game_actions`, because the parameters and the results stay the same. The desktop companion has no list: it passes each name to the game, and the game refuses an unknown name (`unknown_action`). Thus a new action needs only a release of SAM, not of the desktop companion. The names stay under the control of SAM (its list and the grants, decision 67), of the switch of the actions in the desktop companion, and of the game. Later, the desktop companion can ask the game for its list (`ListTriggerableActions`) and report it to SAM.
- **72. SAM does not use the clock of the game.** A frame has the clock of the game, synchronized with the server (`header.game_time_unix_ms`). In our recordings, its difference from the clock of the machine changes between sessions and during a session, and the field is absent or wrong in the main menu and while the game loads (see [The time of a frame](./grpc-interface.md#the-time-of-a-frame)). Thus the time of the observation stays the time when the gRPC connector received the frame (see [Time](#time)).
- **73. The upload of the frames follows the changes, not a fixed interval** (decision of the owner on 2026-12-19). The gRPC connector uploads each frame that differs from the frame before it, and the relay stores each change. A fixed interval misses values that the game sends only in one frame. The connector keeps the last 10 minutes without a connection, thus a short interruption loses nothing. The buffer is only in the memory of the desktop companion, because the frames contain all data of the game. Result: after a long interruption, the history is complete after approximately 30 seconds. The live lane does not wait for the buffer (decision 74).
- **74. A live lane next to the history lane** (decision of the owner on 2026-12-20). The live data needs a short delay, and the history needs each frame. One lane for both makes one of them worse: a shorter interval of the blocks multiplies the transactions of the database for each owner, also without a viewer. Thus the live lane is fast, has no storage and runs only while a viewer watches, and the history lane sends one block every 20 seconds (see [Data flow](./data-flow.md)). A longer block saves almost no bytes, and at 30 seconds the stored states would reach their stale time: the friend list would show active citizens as inactive.
  - The live lane sends 4 updates each second for the Game MFD (also for its group widgets, decision 76), and 1 for the lineup status, the friend list and the Game Telemetry Inspector. Each update has all changed frames since the last one, because the game sends some values in one frame only. The viewer gets the changed fields, and the full state every 10 seconds.
  - The frames of both lanes go up as binary messages, each block compressed alone. Thus a lost block does not break the next one.
  - An animation in a control UI must not delay a value: a maximum of 100 ms.
  - The live lane uses the existing live grants. A viewer sees the same data, only more often, and a second setting is difficult to explain to the owners.
  - No direct connection between the desktop companion and a browser: the Game MFD runs on all types of devices, and the delay through the relay service is sufficient.
  - Result: the current state in the database is up to 20 seconds old, and a crash of the desktop companion can lose the last 20 seconds of the history.
- **75. `player_status` version 4 and mapping version 4: a tracked contract without a title stays a contract.** The official schema does not tell that the title can be empty, and proto3 gives an empty text for an absent text. In version 3, the schema refused an empty title, thus `tracked_contract` was empty until the next revision of the contract ([#2345](https://github.com/simonknittel/sam/issues/2345)). Version 4 gives null for an empty title, like for the id, the giver and the objective. A released version does not change (principle 10), thus this is a new version. Results: the relay derives only version 4 (decision 56), and the current states of version 3 show again after the next frame of the runtime. The history keeps the rows of version 3.
- **76. The group widgets of the Game MFD watch only the shown citizens** (decision of the owner on 2026-12-21). The group widgets of the Game MFD show the live data of other citizens and request their actions ([#2342](https://github.com/simonknittel/sam/issues/2342)). The grants decide, like for each consumer (see [Effective access](#effective-access)): a group widget lists an owner only with a valid live grant for the viewer on `player_status`, `location` or `game_session`, like the [friend list](#friend-list), and a key requests only the game actions that a grant for actions names (decision 67). A measurement of the traffic on a recorded game session gave these rules:
  - No watch for an owner that no group widget shows. The list of the candidates tells from the stored states who is online and who is on the shard of the viewer, and the view reads it at an interval, like the friend list. Thus an owner that no widget shows starts no live lane. The sources "online" and "same shard" follow a change with a delay: the next block of the history lane, and the next read of the list.
  - The shown owners get the interval of the Game MFD (decision 74).
  - The watch has only the states of the cells of the group widgets, and `game_session` for the rule of the main menu and the loading screen.
  - The watch is only for the group widgets of the open page. A page switch changes the watched owners, and their values come with the next snapshot. The own watch keeps the states of all pages, because the automatic page switch needs them.

  Reasons: most of the traffic to the viewer is `player_status` and the debug info of `game_session` of each watched owner who plays. A watched owner also uploads the live lane at the interval of the Game MFD. A watch of all candidates multiplies both, also for the owners that the viewer does not see. Results:
  - The view does not watch a selected owner without a valid live grant. Thus the watched owners are always candidates, and the list of the candidates keeps their number below the maximum of the consumer client (`MAXIMUM_WATCHED_OWNERS`). The document of a dashboard needs no limit for it.
  - A tab with a group widget on its open page has a second watch lease for each capability of this watch. Thus fewer open tabs of a viewer reach the limit of the watch leases (see [Limits](#limits)).
  - The debug info of `game_session` changes each second and is most of the traffic of this state. A lower rate for it needs a change of the relay service.
