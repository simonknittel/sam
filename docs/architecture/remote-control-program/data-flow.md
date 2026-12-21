# Data flow of the Remote Control Program

This document is an overview: what happens where, from the game client to the screen of a viewer. The details and the decisions are in the [architecture](./README.md), and the exact values are in the [code](#where-to-change-what).

## What happens where

```mermaid
flowchart TB
  subgraph owner ["Computer of the owner"]
    game["<b>Game client</b><br/>sends many frames<br/>each second"]
    companion["<b>Desktop companion</b><br/>leaves out equal frames<br/>compresses the frames"]
  end

  subgraph sam ["SAM"]
    relay["<b>Relay service</b><br/>decodes the frames<br/>checks the access<br/>selects the changed fields"]
    database[("<b>Database</b><br/>all frames<br/>and the history")]
    soketi["<b>Soketi</b><br/>passes the messages on"]
  end

  browser["<b>Browser of the viewer</b><br/>updates the state<br/>shows the changes at once"]

  game --> companion
  companion ==>|"LIVE LANE<br/>several times each second,<br/>only while a viewer watches"| relay
  companion -->|"HISTORY LANE<br/>some times each minute,<br/>also without a viewer"| relay
  relay -->|"history lane"| database
  relay ==>|"live lane"| soketi
  soketi ==>|"live lane"| browser
```

## The lanes

Two lanes carry the frames of the game, because the two purposes need different things:

| | Live lane | History lane |
| - | - | - |
| Purpose | Show a value as soon as possible | Keep each frame |
| Runs | Only while a viewer watches | Always |
| Speed | Several updates each second | Some large blocks each minute |
| Stored | No | Yes |
| A message is lost | No problem, the next one replaces it | The desktop companion sends it again |

The other data has its own ways: the log entries go up in batches when the log file has new lines, and an action goes to the game at once (see [Action lifecycle](./README.md#action-lifecycle)).

## When a viewer opens a page

```mermaid
sequenceDiagram
  participant companion as Desktop companion
  participant relay as Relay service
  participant browser as Browser

  loop Always
    companion->>relay: History lane: block with all frames
    Note over relay: Stores the block in the database
  end

  browser->>relay: Page opens (through the app)
  Note over relay: Checks the access of the viewer
  relay->>companion: Start the live lane
  relay->>browser: Full state

  loop While the page is visible
    companion->>relay: Live lane: new frames
    relay->>browser: Changed fields
  end

  browser->>relay: Page closes, or the tab is hidden
  relay->>companion: Stop the live lane
```

- **The page decides the rate.** The Game MFD is fast, also for the other citizens of its group widgets. The lineup status, the friend list and the Game Telemetry Inspector are slower, because they show many citizens or need no fast values.
- **The existing access applies.** Only a viewer with access to the live data can start the live lane of an owner.
- **More than one viewer:** the desktop companion sends the data only once, at the rate of the fastest page.

## How the load stays small

- **On the computer of the owner:** the live lane is off without a viewer. The [friend list](./README.md#friend-list) and the group widgets of the Game MFD ([decision 76](./README.md#decisions)) find the online citizens in the stored data of the history lane, and start the live lane only for the citizens that they show. The frames repeat most of their bytes, thus the compression removes most of the data.
- **In the relay service and the database:** only the history lane writes to the database, in few large blocks. The live lane makes no traces, only metrics.
- **At the viewer:** only the changed fields arrive. From time to time, the full state corrects a lost message.

## Where to change what

| What | Where |
| - | - |
| Intervals of the live lane | `LIVE_UPDATE_INTERVALS` in [`catalog.ts`](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts). The use case of each page selects one of them, for example [`watchGameMfdStates.ts`](../../../pnpm-monorepo/packages/application/src/gameMfd/watchGameMfdStates.ts). The relay service tells the interval to the desktop companion, thus a change needs no release of it. |
| Interval of the history lane, limits of the upload | `GRPC_CONNECTOR` in [`catalog.ts`](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/catalog.ts). The desktop companion gets the values with the shared definitions, thus a change needs a release of it. |
| Start and stop of the live lane | [`liveLanes.ts`](../../../pnpm-monorepo/apps/relay/src/liveLanes.ts) |
| Messages to a viewer: the interval, the changed fields, the full state | [`stateDelivery.ts`](../../../pnpm-monorepo/apps/relay/src/delivery/stateDelivery.ts) |
| Storage of the frames and the history | [`publishGrpcFrames.ts`](../../../pnpm-monorepo/packages/application/src/remoteControlProgram/states/publishGrpcFrames.ts) |
| Compression in the desktop companion | `packed_frames.rs` in the repository of the desktop companion |
| Reception in the browser | [`CurrentStatesConsumer.ts`](../../../pnpm-monorepo/apps/app/src/modules/remote-control-program/consumer/CurrentStatesConsumer.ts) |
| Sampling of the traces | [`traceSampler.ts`](../../../pnpm-monorepo/apps/relay/src/traceSampler.ts) |
