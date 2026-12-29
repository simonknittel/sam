# The gRPC interface of the game client

The Star Citizen game client can start a local gRPC server. The game calls it "Game Telemetry". The [gRPC connector](./README.md#the-grpc-connector) of the Remote Control Program uses it.

Cloud Imperium Games (CIG) documents the service ([telemetry-service.md](https://github.com/cig-oss/starcitizen-sdk/blob/sc-5.0.4/docs/telemetry-service.md)) and the messages in the official SDK [`cig-oss/starcitizen-sdk`](https://github.com/cig-oss/starcitizen-sdk). The `.proto` files are also [in this repository](../../../pnpm-monorepo/packages/domain/game-telemetry-proto/README.md). This document gives only what our tests show and what matters for SAM.

> [!IMPORTANT]
> CIG can change the interface with each game patch. If a finding names no other build, it comes from the tests of 2026-12-18 on the PTU 5.0 (build 13459838). SAM and the desktop companion support the interface from 5.0.

Rules for this document:

- Give the date and the game build of a finding from a different test.
- The official SDK is the source for the names, the meanings and the units. Mark a statement of the SDK that a test does not confirm or that a test contradicts.
- Do not use community sources (decision 49 of the [architecture](./README.md#decisions)).
- Describe what the tests show. Do not guess the plans of CIG.

## Summary

| Topic | Finding |
| - | - |
| Endpoint | `127.0.0.1:2942`. The setting "Local Services Access" of the game can also open it to the network. |
| Transport | gRPC over HTTP/2 without TLS (prior knowledge). Each call needs the passphrase of the game. |
| Discovery | No server reflection, no health service, no metadata |
| Frames | Approximately 19 frames each second. More than one client gets the full stream at the same time. |
| Actions | 193 actions (see [ListTriggerableActions](#listtriggerableactions)) |
| Game build | Not in the interface (see [Game build](#game-build)) |
| Browser | No access. A native program on the machine is necessary. |

## Enable Game Telemetry

The settings are in Options → "Comms, FOIP, VR & Head Tracking", at the bottom of the list:

| Setting | Meaning |
| - | - |
| Local Services Access | "External" accepts connections from the network, without encryption. |
| Game Telemetry | The game sends its data to local programs. |
| Game Telemetry Actions | Local programs can trigger the actions of the game. |
| Game Telemetry Debug Info | The frames contain the debug part (`game.debug`). |
| Game Telemetry Passphrase | A click copies the passphrase. |
| New Game Telemetry Passphrase | Makes a new passphrase. The connected programs need the new passphrase. |

The port has no setting in the game. The console variable `grpc.client.server.port` in the `USER.cfg` of the environment folder changes it.

### Passphrase

- Each call needs the metadata `authorization: Bearer <passphrase>`.
- Without the correct metadata, the game answers `UNAUTHENTICATED` (status 16).

From the SDK (not tested):

- A passphrase has a maximum of 128 printable ASCII characters and no space at its start or its end.
- After a burst of wrong passphrases, each call fails with `RESOURCE_EXHAUSTED` for up to one second, also with the correct passphrase.
- Until the game has a passphrase, each call fails with `UNAVAILABLE`.
- A new passphrase ends the open streams with `UNAUTHENTICATED`.

## Transport

- The server accepts only HTTP/2 with prior knowledge. A request with HTTP/1.1 gets HTTP/2 frames back.
- The server has no reflection. Thus a client that decodes the messages must contain the message definitions. In the Remote Control Program, only the relay decodes them.
- From WSL2 with mirrored networking, `127.0.0.1:2942` reaches the server on Windows.

## Browser access

No browser can use the interface (test of 2026-11-21, PTU build 13248297):

1. **Cleartext HTTP/2.** A browser uses HTTP/2 only with TLS.
2. **No gRPC-Web.** The server accepts only native gRPC, which needs HTTP trailers. The Fetch API of a browser cannot read them.
3. **No CORS.** The server does not answer a preflight request.

Thus the gRPC connector needs a native program on the machine: the [desktop companion](./README.md#desktop-companion).

## Service and calls

### TelemetryStream

- A frame contains only the parts that apply at that time. For example, the part `vehicle` exists only while the player sits in a powered vehicle. After the power off, it disappears also while the player still sits in the seat.
- The frames contain no state of the in-game party.

#### Events

- The game sends an event (spawn, death, downed, respawn, "enter seat", "leave seat") only in one frame. A client that does not get the frame loses the event.
- The interface has no continuous state of a downed or dead player, and no event of a revive.
- The recordings have no life event. When the player joins a server from the main menu, the game gives no spawn event.

Thus the relay keeps the last life event (decision 70 of the [architecture](./README.md#decisions)).

#### The time of a frame

`header.game_time_unix_ms` is officially the game clock, synchronized with the server. The recordings compare it with the time of the arrival of each frame:

- In the universe, the clock is regular. But its offset is different for each session (from +290 ms to -324 ms), and it moves during a session.
- In the main menu and while the game loads, the field is absent or wrong, with jumps of up to 11 seconds.

Thus SAM does not use this clock (decision 72 of the [architecture](./README.md#decisions)).

#### Main menu and stop of the game

- In the main menu, the frames have no parts of the universe.
- When the game stops, the connection resets: the server sends no gRPC status and no trailers, and the client library gives `UNAVAILABLE` (test of 2026-12-01, LIVE 4.10.3, build 13220821).

#### Field map of 5.0

The findings about the fields that the comments of [types.proto](../../../pnpm-monorepo/packages/domain/game-telemetry-proto/proto/sc/game/telemetry/v1/types.proto) do not give. The raw data of the [Game Telemetry Inspector](./README.md#game-telemetry-inspector) shows the name, the path and the value of each field. The recordings: the pilot seat of an RSI Apollo Medivac with triggers of the actions one by one, and 10 minutes of play (on foot, a tracked contract, a flight with a quantum jump, the main menu).

| Field | What the recordings show |
| - | - |
| `vehicle.state.doors.lock_state` | Always 1 (unlocked), also after `v_lock_all_doors` |
| `vehicle.state.annunciators.qdrv` | 1 (nominal) in NAV mode and 2 (off) in SCM |
| `vehicle.state.flight.settings.ifcs_esp`, `.ifcs_stability`, `.ifcs_core`, `.ifcs_command_behaviour` | Their actions gave no change |
| `vehicle.state.flight.settings.ifcs_cruise_mode` | Follows `v_ifcs_throttle_set_sticky` and `_normal` |
| `vehicle.state.flight.settings.ifcs_proximity_assist` | One change after `v_ifcs_proximity_assist_toggle`. The next toggles gave no change. |
| `vehicle.state.flight.instruments.speed` | Does not show the speed of the quantum travel |
| `vehicle.state.flight.instruments.hydrogen_fuel`, `.quantum_fuel` | Absent without power of the thrusters. Thus an absent value is an empty tank only with power. |
| `vehicle.state.flight.instruments.boost` | Only `reserves`. `engaged`, `output` and `critical` never came. |
| `vehicle.state.flight.instruments.altitude`, `.radar_altitude` | From 1,000,000 m, the game has no altitude. The formatter of the SDK uses the same limit. |
| `vehicle.state.power.shield_generators`, `.shield_emitters` | NAV mode turns both off |
| `vehicle.state.shields.level` | Rises from 0 to 1 in approximately 30 seconds after the power-up, and falls in NAV mode |
| `vehicle.state.master_mode.spooled` | Off for 0.2 to 8 seconds after a change of the mode |
| `vehicle.state.quantum_travel` | The destination came from the last frame of the alignment. The time to the arrival and the distance came only during the travel. |
| `weapons.weapons` | The name has the entity id, for example `KLWE_LaserRepeater_S4_100000000013`: the official example is a display name. `ready_to_fire` is off in the operator mode "scanning". |
| `actor.state.seat_name` | Has the entity id |
| `actor.state.location.armistice_zone` | Flickers at the edge of the zone |
| `game.menu_open` | Never came. Officially the pause menu, not the mobiGlas. |
| `game.game_mode` | `SC_Default` in the universe, `SC_Frontend` in the main menu, absent while the game loads |
| `game.debug` | Changes approximately once each second |

- **`enabled` and `active`:** a flight setting has two flags. The comments of the SDK contradict each other. In the recordings, `enabled` follows the switch of the pilot, and `active` is on while the setting has an effect. Example: without power of the thrusters, `ifcs_g_safe` stays enabled, but it is not active.
- **No id of the vehicle:** no field identifies the vehicle. The entity ids in the names of the seat and of the weapons are the ids of these items, thus each player in the same ship has different ids.
- **The tracked contract:** the game sends `details` once for each `revision`. A new connection while a contract is tracked gets them once too (from the SDK, not tested). The relay keeps the last details (decision 66 of the [architecture](./README.md#decisions)).

### ListTriggerableActions

The response gives the name, the category and the flag `holdable` of each action. The list of SAM is `GAME_ACTIONS` in [gameActions.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/gameActions.ts), from the official SDK (decision 71 of the [architecture](./README.md#decisions)).

The test in the pilot seat gave the same actions, except `foip_pushtotalk` and `foip_pushtotalk_proximity`. We did not test why.

### TriggerGameAction

The request has the name of the action and an optional hold time of a maximum of 10 seconds.

| Value | Status | Test | Reason in the action result |
| - | - | - | - |
| 1 | OK | Each applied action | (`applied`) |
| 2 | Unknown action | `does_not_exist` | `unknown_action` |
| 3 | Action map not active | `emote_wave` in the pilot seat | `action_map_inactive` |
| 4 | Rate limited: the same action again within 200 ms, or a hold of this action that did not end | 9 of 11 calls of `v_lights_off` in 230 ms | `rate_limited` |
| 5 | Failed | Not seen | `failed` |
| 6 | Hold not allowed | `v_lights_on` with a hold time | `hold_not_allowed` |
| 7 | Filtered: the game blocks the action, for example during a cutscene or in a menu | Not seen | `filtered` |

A different value gives the reason `status_<value>`.

Each program with the passphrase can trigger each listed action, also `v_self_destruct`.

## Game build

The interface gives no game build and no game environment. They are in the files of the game:

- The first lines of `Game.log` give the build number (`BackupNameAttachment=" Build(13248297) …"`) and the folder of the game environment (`Executable: …\StarCitizen\PTU\Bin64\StarCitizen.exe`).
- The file `build_manifest.id` of each environment folder is JSON. Its object `Data` has the game version (`Version`, for example `5.0.202.10025`) and the build number (`RequestedP4ChangeNum`).

The RSI Launcher shows a different version (for example `5.0.0-ptu.13284307`), which it gets from a web service. Only its last part, the build number, is in the files of the game.

Decisions 17 and 39 of the [architecture](./README.md#decisions) tell how the connectors use these files.

## Requirements for the gRPC connector

[Connectors](https://github.com/simonknittel/sam-desktop-companion/blob/main/docs/connectors.md#grpc-connector) of the desktop companion describes the implementation. The interface and SAM need these rules:

- It connects to `127.0.0.1` on the port of `USER.cfg` of the environment folder of the running game, else on the port 2942 (decision 39 of the [architecture](./README.md#decisions)). It only reads this file.
- It sends the passphrase with each call. After `UNAUTHENTICATED`, it asks the owner for the passphrase again, and does not try again with the same passphrase.
- It does not decode the messages (decision 47). It limits the size of a message, and uploads the message without the 5 bytes of the gRPC framing.
- It passes each name of a game action from SAM to the game (decision 71), and maps the status of the game to the action result.
- It connects again with increasing delays, and tells the owner the reason when it gets no stream.

## Open questions

Tests can answer these questions:

- Do the life events come as the SDK documents them (see [#2287](https://github.com/simonknittel/sam/issues/2287))? Which event comes when the player leaves the game while downed?
- Which values does the game give for the hull and the shields with damage, for VTOL and transformation, for the boost while it is engaged, and for the CrimeStat?
- Does a new connection get the details of a contract that the player tracked before?
- Does the list of the actions change with the situation (on foot, in a seat, in a ship)?

Only CIG can answer this question: Will the interface supply the build number and the game environment?
