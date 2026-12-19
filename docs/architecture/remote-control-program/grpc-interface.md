# The gRPC interface of the game client

The Star Citizen game client can start a local gRPC server. Since Star Citizen 5.0, the game calls it "Game Telemetry", and the UIs of SAM and of the desktop companion use this name. The [gRPC connector](./README.md#the-grpc-connector) of the Remote Control Program uses it. Cloud Imperium Games (CIG) [announced it](https://robertsspaceindustries.com/en/comm-link/transmission/21500-Introducing-Telemetry-StarDeck) with an official SDK: [`cig-oss/starcitizen-sdk`](https://github.com/cig-oss/starcitizen-sdk). The SDK documents the service ([telemetry-service.md](https://github.com/cig-oss/starcitizen-sdk/blob/sc-5.0.4/docs/telemetry-service.md)) and the messages (`.proto` files). This document does not repeat it: it collects what our tests show, and what matters for SAM.

> [!IMPORTANT]
> In 2026-12, the PTU 5.0 has Game Telemetry with its own settings in the game, a passphrase, more data and 193 triggerable actions (see [Field map of 5.0](#field-map-of-50)). LIVE 4.10.3 has the older server without a passphrase and without the actions. The desktop companion supports only 5.0: the owner accepted on 2026-12-18 that LIVE 4.10.3 stops working. CIG can change the schema with each game patch ([SCHEMAS.md](https://github.com/cig-oss/starcitizen-sdk/blob/sc-5.0.4/SCHEMAS.md) of the SDK). Thus each finding of a test in this document describes one build at the date of its test (see [Test log](#test-log)).

Rules for this document:

- Give the date and the game build of each finding (see [Test log](#test-log)).
- The official SDK is the source for the names, the meanings and the units. Mark a statement of the SDK that a test does not confirm or that a test contradicts.
- Do not use community sources (decision 49 of the [architecture](./README.md#decisions)).
- Describe what the tests show. Do not guess the plans of CIG.

## Summary

| Topic | Finding |
| - | - |
| Endpoint | `127.0.0.1:2942`, only on the loopback address. 5.0: the setting "Local Services Access" of the game can also open it to the network. |
| Transport | gRPC over HTTP/2 without TLS (prior knowledge). 5.0: each call needs the passphrase of the game (see [Passphrase](#passphrase)). LIVE 4.10.3: no authentication. |
| Enable | 5.0: the settings of the game (see [Enable Game Telemetry](#enable-game-telemetry)). LIVE 4.10.3: lines in `USER.cfg`. |
| Discovery | No server reflection, no health service, no metadata (also on 5.0 on 2026-12-18) |
| Service | `sc.game.telemetry.v1.GameTelemetryService` |
| Calls | `TelemetryStream` (server-streaming, approximately 16 frames each second on LIVE 4.10.3 and 19 on 5.0). On 5.0 also `ListTriggerableActions` (193 actions) and `TriggerGameAction`. |
| Actions | LIVE 4.10.3: none (`ListTriggerableActions` gives `UNIMPLEMENTED`). PTU 5.0: they work (see [TriggerGameAction](#triggergameaction)). |
| Clients | More than one client gets the full stream at the same time. |
| Main menu, stop | LIVE 4.10.3: in the main menu, the stream repeats the last frame of the universe. 5.0: the frames in the main menu have no parts of the universe. When the game stops, the connection resets without a gRPC status (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)). |
| Game build | Not in the interface. The desktop companion finds the build of the running game itself (see [Game build](#game-build)). |
| Browser | No access. A native program on the machine is necessary. |

## Enable Game Telemetry

Star Citizen 5.0 (PTU build 13459838, 2026-12-18) has its own settings: Options → "Comms, FOIP, VR & Head Tracking", at the bottom of the list:

| Setting | Values | Meaning |
| - | - | - |
| Local Services Access | Local Only, External | "External" accepts connections from the network. The connection has no encryption (warning of the SDK). |
| Game Telemetry | Yes, No | The game sends its data to local programs. |
| Game Telemetry Actions | Yes, No | Local programs can trigger the actions of the game. |
| Game Telemetry Debug Info | Yes, No | The frames contain the debug part (`game.debug`, see [Field map of 5.0](#field-map-of-50)). |
| Game Telemetry Passphrase | A button with the passphrase | A click copies the passphrase. |
| New Game Telemetry Passphrase | Regenerate | Makes a new passphrase. The connected programs need the new passphrase. |

The SDK names the console variables behind these settings, and two variables without a setting: the interval between two frames (`server.game.telemetry.stream.interval.ms`, 50 ms) and the port (`grpc.client.server.port`, 2942, from 1024 to 65535).

The desktop companion does not change `USER.cfg` any more: the owner turns on Game Telemetry in the settings of the game, and gives the passphrase to the desktop companion (decision 60 of the [architecture](./README.md#decisions)).

### Passphrase

Tested on the PTU 5.0 (build 13459838) on 2026-12-18:

- Each call (`TelemetryStream`, `ListTriggerableActions`, `TriggerGameAction`) needs the metadata `authorization: Bearer <passphrase>`.
- Without the metadata, with a wrong passphrase, or with the passphrase without `Bearer `, the game answers `UNAUTHENTICATED` (status 16) with the details `Missing or wrong telemetry passphrase. Send 'authorization: Bearer <passphrase>'.`
- The passphrase of the test had three English words with `-` between them.

From the SDK (not tested):

- The game makes the passphrase when the owner turns on Game Telemetry without one, and keeps it in the profile. The owner can also set an own passphrase.
- A passphrase has a maximum of 128 printable ASCII characters and no space at its start or its end. The client of the SDK removes these spaces from its input.
- After a burst of wrong passphrases, each call fails with `RESOURCE_EXHAUSTED` for up to one second, also with the correct passphrase.
- Until the game has a passphrase, each call fails with `UNAVAILABLE`.
- A new passphrase ends the open streams with `UNAUTHENTICATED`.

### LIVE 4.10.3

Tested on LIVE and on the PTU before build 13459838: these lines in `USER.cfg` in the folder of the game environment (for example `StarCitizen/PTU/USER.cfg`). Spaces around `=` also work. Until release 0.2, the desktop companion could add them. Later releases only read the port (decision 60).

```ini
grpc.client.server.enabled=true
grpc.client.server.port=2942
server.game.telemetry.enabled=true
```

`Game.log` of the PTU 5.0 then shows the server and its endpoint:

```text
[Notice] <Register Service> Service 'sc.game.telemetry.v1.GameTelemetryService' registered [Team_OnlineTech][gRPC]
   Endpoint '127.0.0.1:2942' Secured: False
[Notice] <GameTelemetry> Using the local services server started at launch [Team_GameServices][Services]
```

`Game.log` of LIVE 4.10.3 shows other lines:

```text
[Notice] <Register Service> Service 'sc.game.telemetry.v1.GameTelemetryService' registered [Team_OnlineTech][gRPC]
[Notice] <GRPC Server> Services configured: 1 [Team_OnlineTech][gRPC]
   [sc.game.telemetry.v1.GameTelemetryService]: 127.0.0.1:2942 [Insecure]
```

The game also writes a line when a client connects or disconnects, on LIVE and on the PTU. These lines appeared for the stream calls of the test:

```text
[Notice] <GameTelemetry> Client connected (id=1 total=1) [Team_GameServices][Services]
[Notice] <GameTelemetry> Client disconnected (id=1 remaining=0) [Team_GameServices][Services]
```

## Transport

- The server listens only on `127.0.0.1`. `Game.log` says `Secured: False`: no TLS.
- LIVE 4.10.3 has no authentication: each local program can connect. 5.0 needs the passphrase (see [Passphrase](#passphrase)).
- The server accepts only HTTP/2 with prior knowledge (cleartext HTTP/2). A request with HTTP/1.1 gets HTTP/2 frames back.
- The server has no server reflection (`grpc.reflection.v1` and `grpc.reflection.v1alpha` give `UNIMPLEMENTED`) and no health service (`grpc.health.v1.Health` gives `UNIMPLEMENTED`). Thus a client that decodes the messages must contain the message definitions. In the Remote Control Program, only the relay decodes them (see [Requirements for the gRPC connector](#requirements-for-the-grpc-connector)).
- The responses have no initial metadata and no trailing metadata.
- From WSL2 with mirrored networking, `127.0.0.1:2942` reaches the server on Windows.

## Browser access

No browser can use the interface. The test of 2026-11-21 confirmed these reasons:

1. **Cleartext HTTP/2.** A browser uses HTTP/2 only with TLS. For a URL with `http://`, it sends HTTP/1.1. The server does not accept HTTP/1.1.
2. **No gRPC-Web.** A request with the content type `application/grpc-web+proto` gets `grpc-status: 2` with `Missing :te header`. The server accepts only native gRPC. Native gRPC needs the header `te: trailers` and HTTP trailers. The Fetch API of a browser cannot send this header and cannot read trailers.
3. **No CORS.** The server does not answer a preflight request.

Thus the gRPC connector needs a native program on the machine: the [desktop companion](./README.md#desktop-companion).

## Service and calls

The official message definitions are in [`game-telemetry-proto/`](../../../remote-control-program-definitions/game-telemetry-proto/README.md): unchanged copies of the `.proto` files of the SDK with their licence (decision 68 of the [architecture](./README.md#decisions)). Their comments tell the meaning and the unit of each field.

```proto
service GameTelemetryService {
  rpc TelemetryStream (TelemetryStreamRequest) returns (stream TelemetryStreamResponse);
  rpc TriggerGameAction (TriggerGameActionRequest) returns (TriggerGameActionResponse);
  rpc ListTriggerableActions (ListTriggerableActionsRequest) returns (ListTriggerableActionsResponse);
}
```

### TelemetryStream

- The request is empty.
- The PTU 5.0 sends approximately 19 frames each second (58 frames and 59 frames in two tests of 3 seconds). LIVE 4.10.3 sends 15.7 to 17.7 frames each second, with gaps of a maximum of 292 ms (811 ms at the start of a quantum jump). In the main menu, it sends 15 frames each second.
- A frame contains only the parts that apply at that time. LIVE 4.10.3: on foot, a frame contains only `actor` and has 95 to 97 bytes. In a powered ship, a frame has 436 to 442 bytes.
- Proto3 does not send a field with its default value (0, false, an empty text). Thus an absent number is 0, and an absent flag is false.

| Part | Content | Seen on 5.0 |
| - | - | - |
| `header` (1) | The sequence number and the game time of the frame (see [The time of a frame](#the-time-of-a-frame)) | Yes |
| `vehicle` (3) | The vehicle that the player controls | Yes |
| `weapons` (4) | The weapons of the seat with their settings, and the countermeasures | Yes |
| `events` (5) | Spawn, death, downed, respawn, "enter seat", "leave seat" (see [Events](#events)) | One "enter seat" |
| `actor` (6) | The vitals, the surroundings, the seat, the balance, the location and the tracked contract of the player | Yes |
| `force_feedback` (7) | Values for force feedback devices | No |
| `turret` (8) | The light amplification of a manned turret | No |
| `game` (9) | The state of the game, the game mode and the debug info | Yes |

The definitions contain no state of the in-game party.

The vehicle part (`vehicle`) exists only while the player sits in a powered vehicle. After the power off, it disappears also while the player still sits in the seat.

#### Events

The game sends an event only in one frame: the events since the frame before it. The official types are: 1 spawn, 2 dead, 3 "enter seat", 4 "leave seat", 5 respawn, 6 downed.

- The interface has no continuous state of a downed or dead player, and no event of a revive. Thus a client cannot see that a medic revived the player.
- A client that does not get the one frame loses the event. The relay keeps the last life event (decision 70 of the [architecture](./README.md#decisions)).
- Our recordings of 5.0 have one event ("enter seat") and no life event. One recording has the change from the main menu to a server: the game gives no spawn event there.

#### The time of a frame

`header.game_time_unix_ms` (`1.2`) is officially the game clock, synchronized with the server. `header.sequence` (`1.1`) increases by 1 for each frame that the game builds. The recorder of 2026-12-18 also wrote the time of the arrival of each frame. The difference (game time minus arrival):

| Situation | Frames | Difference |
| - | - | - |
| In a hangar, in the pilot seat | 191 | +252 to +290 ms (median +278 ms) |
| After the main menu, in the universe | 76 | +60 to +80 ms (median +71 ms) |
| 10 minutes of play | 11,964 | Mostly -111 to -324 ms (median -182 ms) |
| Main menu | In these 11,964 | Moves down to -1,076 ms. 168 frames have a small number (less than 10,000) that is not a Unix time. |
| Loading | In these 11,964 | 44 frames without the field. During one loading of 51 seconds, steps of approximately 1 second, a delay of up to 11.3 seconds, and one jump of 11.1 seconds. |

- In the universe, the clock is regular: it never moves back, and its steps differ from the steps of the arrival by less than 35 ms.
- The offset is different for each session, and it moves during a session. During the loading and in the main menu, the field is absent or wrong.

Thus SAM does not use this clock (decision 72 of the [architecture](./README.md#decisions)).

#### Main menu and stop of the game

Test of 2026-12-01 (LIVE 4.10.3): a recording of 9 minutes with a quantum jump in the pilot seat, approximately 2 minutes in the main menu, and the stop of the game. `Game.log` of the same session gives the times of the game.

- **Main menu:** the stream does not end. It repeats the last frame of the universe without a change, 15 frames each second (each 66 or 67 ms), until the game stops. In the test, the stream repeated the last frame 2,079 times in 139 seconds. Thus the frames still show the player in the pilot seat (locomotion 3, crew role 1), the vehicle part with the power on, the weapons, the vitals and the wallet balance. No field tells that the game is in the main menu. A client can see the main menu only from the equal frames.
- The frames stopped changing when the game disconnected from the game server: the last changed frame came 0.6 seconds before `Channel Disconnected` in `Game.log`.
- In the universe, the heart rate (`6.1.7`) changes approximately each second. In all recordings, equal frames in the universe came in sequence for a maximum of approximately 1 second (20 frames). One exception: the 60-minute recording of 2026-11-29 has 738 equal frames (approximately 43 seconds) at the end of the EVA. After them, the player was on foot with a heart rate of exactly 60. The recording does not show the cause.
- **Stop of the game:** the stream sent frames until the quit (`SystemQuit` in `Game.log`). 0.4 seconds after the last frame, the connection reset. The server sent no gRPC status and no trailers: the client library gave `UNAVAILABLE` (status 14) with `recvmsg:Connection reset by peer`. `Game.log` showed no `Client disconnected` line. Thus the stop is not a normal end of the call: the process of the game ends, and the connection resets.

#### Field map of LIVE 4.10.3

The decode of the recordings of 2026-11-29 without definitions, from before the official SDK: the paths are field numbers, and the names are our names. The SDK documents 5.0: the official names of these paths are in the [Field map of 5.0](#field-map-of-50). This field map was the source of mapping version 1 of the relay, which is retired (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)). The recordings are an Aegis Tiburon in a hangar of Checkmate: power, lights, landing gear, take-off, flight with boost, NAV mode and SCM, a quantum jump, the landing, the power off, the leave of the seat, the helmet, on foot, collisions with the shields off, a repair, a restock and a refuel, a grenade, a heal and a drink. The [shared test data](../../../remote-control-program-fixtures/README.md#grpc-frames) contains frames of these situations. A later recording of the same day (approximately 60 minutes) adds the player on foot, the pilot seat of an Anvil Hornet F7C-M Mk2, an EVA, and approximately 30 minutes of mining in the seat of a MISC Prospector in space. The shared test data contains no frames of it. A recording of 2026-12-01 (9 minutes) adds a quantum jump of approximately 5 minutes in the pilot seat of an Origin 325a, the main menu and the stop of the game (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)).

| Path | Type | Meaning |
| - | - | - |
| `6.1.1.1` / `6.1.1.2` | float | Health, current and maximum (99.85 → 42.85 after a grenade, 100 after a heal) |
| `6.1.2.1` / `6.1.2.2` | float | Oxygen of the suit, current and maximum (1 of 1; 0.48 outside the breathable air) |
| `6.1.3.1` / `6.1.3.2` | float | Hunger, current and maximum (100 of 100; not tested) |
| `6.1.4.1` / `6.1.4.2` | float | Thirst, current and maximum (73.69 → 100 after a drink) |
| `6.1.5.1` | float | Body temperature in °C (36.5). `6.1.5.2` is always 100. |
| `6.1.7` | float | Heart rate (59 to 88) |
| `6.1.8` | float | Gravity (1.0; 0 in the EVA) |
| `6.1.9` | float | Pressure (1.0; 0.44 outside; 0 in the EVA) |
| `6.2.1` | enum | Locomotion: 1 on foot, 2 EVA, 3 seated |
| `6.2.2` | enum | Crew role: 1 in the pilot seat, 3 in the remote turret seat |
| `6.2.3` | text | Seat name with an entity id, for example `AEGS_Tiburon_SeatDashboard_Pilot_942389233278`. `player_status` gives it without a change (`vitals.seat_name`). |
| `6.2.4` | integer | Wallet balance in aUEC (falls after a repair, a restock and a refuel) |
| `6.3.1` | float | Outside temperature in °C (21; 9.1 outside; -273.15 in the EVA in space) |
| `6.3.3` | flag | Breathable air (absent outside and in the EVA) |
| `3.2.1` | text | Vehicle name with the entity id of the vehicle, for example `AEGS_Tiburon_942389233209`. Each frame of the recordings with the vehicle part has it. `player_status` gives it as `vehicle.name`. |
| `3.2.2` | text | Class name, for example `AEGS_Tiburon`. The recordings show no entity id in it. `player_status` gives it without a change (`vehicle.class_name`). |
| `3.2.8.3.1` | float | Speed in m/s (0 to 975). It does not show the speed of the quantum travel (see `3.2.8.2.7.2`). |
| `3.2.8.3.2` | float | Hydrogen fuel, a ratio (0.94 → 0.90 in 15 minutes) |
| `3.2.8.3.4.1` | float | G-load (1 at rest, 355 at a collision). `3.2.8.3.4.2` (0.7 to 26.7) is not clear. It changed at the end of each quantum jump. |
| `3.2.8.3.5.3` | float | Boost capacity, a ratio (falls while boosting) |
| `3.2.8.3.7` | float | Altitude above the ground in m. In space, the largest value of a 32-bit float. |
| `3.2.8.3.8` | float | Probably the vertical speed in m/s (absent in space) |
| `3.2.8.3.9` | float | Probably the air density (1.2 in the hangar, approximately 0.01 in space) |
| `3.2.8.3.10` | float | Probably the heading in degrees |
| `3.2.5` | flag | Lights on |
| `3.2.8.2.1.1` | flag | Coupled flight. Absent (with `3.2.8.2.1.2`) in decoupled mode. |
| `3.2.8.2.7.2` | flag | Quantum travel (confirmed on 2026-12-01). It was on only during the quantum jumps: for 308.5 seconds in the 325a, for 4.5 minutes in the Prospector, and for 6.5 and 9.3 seconds in the Tiburon. One exception: one single frame when the vehicle part of the Prospector appeared. During a jump, the speed (`3.2.8.3.1`) stays constant at approximately its value at the start (0.0002 m/s in the 325a at rest, 136.5 m/s in the Prospector; in the 6.5 seconds of the Tiburon after a short decrease), and the lamp `3.2.7.3` is 6 for most of the time. When the flag goes off, the speed becomes 0 and the air density gets a new value in the same frame. On 2026-12-01, the scenario had one jump, and `Game.log` wrote `Quantum Drive Arrived - Arrived at Final Destination` less than 1 second after the flag went off. `3.2.8.2.2.2` is off during each jump, but also at other times (for example in the turret seat). |
| `3.2.9.1` | flag | Main power of the vehicle |
| `3.2.9.2` | flag | Power of the thrusters. Without it, the g-load (`3.2.8.3.4`) is absent. |
| `3.2.9.3` | flag | Power of the weapons |
| `3.2.9.8`, `3.2.9.9` | flags | Power of the shields. Both are off with the shields off and in NAV mode. |
| `3.2.9.4`, `3.2.9.5`, `3.2.9.7` | flags | Off after the main power off. The systems are not clear. |
| `3.2.7.6` | enum | The lamp of the master mode: 2 in SCM, 1 in NAV |
| `3.2.7.2`, `3.2.7.3`, `3.2.7.4`, `3.2.7.8` | enums | The lamps of the weapons, the thrusters, the shields and the landing gear (1 normal, 2 off, 6 while it changes, 4 not clear) |
| `3.2.4`, `3.2.7.*` (the others), `3.2.8.1.*`, `3.2.8.2.*` (the others) | enums and flags | The meaning of each value is not clear. |
| `4.4[n].1` | text | A weapon of the seat with an entity id, for example `HRST_LaserBeam_Tiburon_<id>` in the pilot seat of the Tiburon and `BEHR_BallisticCannon_S7_Tiburon_<id>` in its turret. `4.4` is a repeated field with one entry for each weapon: six in the pilot seat of the Hornet (four `KLWE_LaserRepeater_S3` and two `APAR_BallisticGatling_S4`). The Prospector gives only its two `KLWE_LaserRepeater_S1`, without the mining laser. |
| `4.4[n].2` | flag | The weapon has power (off with the power of the weapons) |
| `4.4[n].3` | flag | Ready to fire. Never on for the laser beam of the Tiburon. In the Prospector, it was on for the first 7 minutes, and then 12 times for less than 3 seconds. |
| `4.4[n].4` | flag | Always on |
| `4.5[n].1` / `4.5[n].2` | enum / integer | The countermeasures: type 1 decoys, type 2 noise, with the count that is left (each launch takes 2). Only the pilot seat has the counts. In the turret, the types come without a count. |
| `5.1.1` | enum | An event: 3 when the vehicle part appears for the seat of the player, 4 when it disappears. Not each time: in the recordings, 3 came at 3 of 7 appearances, and 4 at 6 of 7 disappearances. |

LIVE 4.10.3 gives no hull health, no health of the components, no shield values, no power distribution, no ammunition (no field changed while the laser and the ballistic cannon fired), no manufacturer (`3.2.3` is always absent), no doors (`3.2.6` is always absent), no quantum fuel and no location (also not inside a vehicle without a seat). No field changed during the collisions with the shields off.

The recordings also show no quantum fuel (`3.2.8.3.3` is always absent, also during the quantum jumps), no crime stat, no shard, no state of the in-game party and no mining data. During the mining in the Prospector, no new field occurred.

#### Field map of 5.0

The official names of the fields, and what our own recordings of 2026-12-18 show (PTU 5.0, build 13459838). Mapping version 3 of the relay reads these fields (start version `5.0`, see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)). The meanings and the units are in the comments of [types.proto](../../../remote-control-program-definitions/game-telemetry-proto/proto/sc/game/telemetry/v1/types.proto). The raw data of the [Game Telemetry Inspector](./README.md#game-telemetry-inspector) shows the name and the path of each field.

The recordings: the pilot seat of an RSI Apollo Medivac in a hangar of Levski (Nyx), with triggers of the actions of the power, the lights, the doors, the master modes, the operator modes, the flight settings and the weapon settings one by one; then approximately 10 minutes of the owner: the seat left, on foot, a contract tracked in the mobiGlas, the take-off, a quantum jump in NAV mode, the main menu, and back into the universe.

Changes against LIVE 4.10.3: the vehicle name `3.2.1` is the display name without an entity id, `3.2.8.2.7` is the speed limiter (on LIVE 4.10.3 it was on only during quantum jumps), the master mode has its own field, and in the main menu the frames have no parts of the universe (the stream does not repeat the last frame).

| Path | Official name | What the recordings show |
| - | - | - |
| `1.1`, `1.2` | `header.sequence`, `header.game_time_unix_ms` | See [The time of a frame](#the-time-of-a-frame). The sequence mostly increases by 2 or 3 from one sent frame to the next. The same frame came twice in approximately 340 cases. |
| `3.2.1` to `3.2.3` | `vehicle.state.name`, `.class_name`, `.manufacturer` | For example `RSI Apollo Medivac`, `RSI_Apollo_Medivac` and `Roberts Space Industries` |
| `3.2.4` | `vehicle.state.type` | 1 (spaceship) |
| `3.2.5` | `vehicle.state.lights_enabled` | Follows `v_lights_on` and `v_lights_off` |
| `3.2.6.1`, `.2` | `vehicle.state.doors.open_state`, `.lock_state` | The open state follows `v_open_all_doors` and `v_close_all_doors`. The lock state was always 1 (unlocked), also after `v_lock_all_doors`. |
| `3.2.7.1` to `.10` | `vehicle.state.annunciators.pwr`, `.wpn`, `.thr`, `.shld`, `.cool`, `.qdrv`, `.radr`, `.prox`, `.hit`, `.misl` | The lamps of the weapons, the thrusters and the shields follow the power actions. The lamp of the quantum drive is 1 (nominal) in NAV mode and 2 (off) in SCM. |
| `3.2.8.1.1` | `vehicle.state.flight.state.is_landed` | Off after the take-off |
| `3.2.8.1.2` | `vehicle.state.flight.state.gear` | 3 (deployed), 4 (retracting), 1 (retracted) at the take-off |
| `3.2.8.1.3`, `.4` | `vehicle.state.flight.state.vtol`, `.transformation` | Never present in the Apollo |
| `3.2.8.2.1` | `vehicle.state.flight.settings.ifcs_coupled` | Follows `v_ifcs_vector_decoupling_toggle` (see below for `enabled` and `active`) |
| `3.2.8.2.2` | `vehicle.state.flight.settings.ifcs_esp` | The ESP action gave no change. `active` only with power of the thrusters. |
| `3.2.8.2.3` | `vehicle.state.flight.settings.ifcs_gravity_compensation` | Follows its actions |
| `3.2.8.2.4` | `vehicle.state.flight.settings.ifcs_g_safe` | Follows its actions. `active` only with power of the thrusters. |
| `3.2.8.2.5` | `vehicle.state.flight.settings.ifcs_cruise_mode` | Follows `v_ifcs_throttle_set_sticky` and `_normal` |
| `3.2.8.2.6`, `.17` | `vehicle.state.flight.settings.ifcs_spacebreak_enables_boost`, `.ifcs_g_safe_disabled_by_boost` | No change |
| `3.2.8.2.7` | `vehicle.state.flight.settings.ifcs_speed_limiter` | Follows its actions |
| `3.2.8.2.8`, `.9` | `vehicle.state.flight.settings.ifcs_proximity_assist`, `.ifcs_proximity_assist_landing` | One change after `v_ifcs_proximity_assist_toggle`. The next toggles gave no change. |
| `3.2.8.2.10`, `.11`, `.18` | `vehicle.state.flight.settings.ifcs_stability`, `.ifcs_core`, `.ifcs_command_behaviour` | Their actions gave no change |
| `3.2.8.2.12` to `.15` | `vehicle.state.flight.settings.advanced_hud_enabled_scm`, `.advanced_hud_enabled_nav`, `.advanced_hud_labels`, `.course_prediction` | `v_flight_advanced_hud_toggle` in SCM changes `.12` |
| `3.2.8.2.16` | `vehicle.state.flight.settings.ifcs_wind_compensation` | Follows its actions |
| `3.2.8.2.19` | `vehicle.state.flight.settings.flight_light_amplification` | Follows its actions |
| `3.2.8.3.1` | `vehicle.state.flight.instruments.speed` | As on LIVE 4.10.3: it does not show the speed of the quantum travel |
| `3.2.8.3.2`, `.3` | `vehicle.state.flight.instruments.hydrogen_fuel`, `.quantum_fuel` | Without power of the thrusters, the game sends neither of the two. Thus an absent hydrogen fuel is an empty tank only with power. |
| `3.2.8.3.4.1`, `.2` | `vehicle.state.flight.instruments.g_meter.current`, `.max` | `max` (the peak since the last reset) is in each frame. `current` is 0 without power of the thrusters. |
| `3.2.8.3.5` | `vehicle.state.flight.instruments.boost` | Only `reserves` (`.3`). `engaged`, `output` and `critical` never came. |
| `3.2.8.3.6`, `.7` | `vehicle.state.flight.instruments.altitude`, `.radar_altitude` | In space, the radar altitude is the largest value of a 32-bit float |
| `3.2.8.3.8` to `.10` | `vehicle.state.flight.instruments.vertical_speed_indicator`, `.atmospheric_density`, `.heading` | Present |
| `3.2.9.1` to `.9` | `vehicle.state.power.powerplants`, `.engines`, `.weapons`, `.coolers`, `.life_support`, `.gravity_generators`, `.sensors`, `.shield_generators`, `.shield_emitters` | Follow the power actions. NAV mode turns both shield flags off. |
| `3.2.10.1`, `.2` | `vehicle.state.shields.level`, `.faces` | Rise from 0 to 1 in approximately 30 seconds after the power-up, and fall in NAV mode. The Apollo has one face. |
| `3.2.11` | `vehicle.state.health` | 1.0 (not tested with damage) |
| `3.2.12.1`, `.2` | `vehicle.state.master_mode.mode`, `.spooled` | 1 NAV and 2 SCM. `spooled` is off for 0.2 to 8 seconds after a change. |
| `3.2.13` | `vehicle.state.quantum_travel` | 1 off, 2 idle, 3 aligning, 4 traveling and 5 cooldown. The destination came in the last frame of the alignment and during the travel. The time to the arrival and the distance came only during the travel. |
| `4.1.1` to `.8` | `weapons.settings.fallback_convergence_distance`, `.magnified_ui`, `.precision_lines`, `.staggered_fire`, `.use_lag_pips`, `.use_single_pips`, `.use_fading_pips`, `.gimbals_locked` | `.2` to `.8` follow their actions |
| `4.2`, `4.3` | `weapons.preset_index`, `.preset_name` | Never came (0 and empty) |
| `4.4[n]` | `weapons.weapons` | The name has the entity id, for example `KLWE_LaserRepeater_S4_100000000013`: the official example is a display name. `ready_to_fire` is off in the operator mode "scanning". |
| `4.5[n]` | `weapons.countermeasures` | 1 decoys, 2 noise, with the amount |
| `5.1[n].1` | `events.events.type` | See [Events](#events) |
| `6.1` | `actor.vitals` | As on LIVE 4.10.3. `intoxication_level` (`.10`) never came (0). |
| `6.2.1` to `.3` | `actor.state.locomotion`, `.crew_role`, `.seat_name` | The seat name has the entity id |
| `6.2.4` | `actor.state.uec_balance` | Present in each frame with `actor.state`, never 0 |
| `6.2.5` | `actor.state.operator_mode` | 3 combat, 4 turret (after `v_operator_mode_cycle_forward` in the pilot seat), 6 scanning and 8 quantum navigation (in NAV mode). The actions of the mining, the salvage, the refuel and the flight mode gave no change in the Apollo. |
| `6.2.6.1[n]` | `actor.state.location.hierarchy` | Three levels in Levski, only the system in space |
| `6.2.6.2`, `.3` | `actor.state.location.jurisdiction`, `.armistice_zone` | Change during the flight. The armistice zone flickers at its edge. |
| `6.2.7` | `actor.state.tracked_contract` | See below |
| `6.2.8` | `actor.state.crime_stat` | Never came (0) |
| `6.2.9` | `actor.state.player_name` | The handle |
| `6.3.1` to `.3` | `actor.environment.external_temperature`, `.ambient_radiation_rate`, `.breathable_atmosphere` | As on LIVE 4.10.3 |
| `9.1` | `game.state` | 1 main menu, 2 loading, 3 in the universe |
| `9.2` | `game.menu_open` | Never came. Officially the pause menu, not the mobiGlas. |
| `9.3` | `game.game_mode` | `SC_Default` in the universe, `SC_Frontend` in the main menu, absent while loading |
| `9.5` | `game.debug` | Only with the setting "Game Telemetry Debug Info". It changes approximately once each second. |

- **`enabled` and `active`:** a flight setting has two flags (`Availability`). The comments of the SDK contradict each other: `enabled` is "the system is installed and can be toggled" or "the pilot can toggle this setting". In the recordings, `enabled` follows the switch of the pilot, and `active` is on while the setting has an effect. Examples: decoupled mode turns both flags of `ifcs_coupled` off. Without power of the thrusters, `ifcs_g_safe` and `ifcs_esp` stay enabled, but they are not active.
- **No id of the vehicle:** no field of the official schema and of the recordings identifies the vehicle. `3.2.1` and `3.2.2` are the names of the model. The entity ids in the names of the seat (`6.2.3`) and of the weapons (`4.4[n].1`) are the ids of these items, thus each player in the same ship has different ids.
- **The altitude:** the game gives a value from 1,000,000 m when it has no altitude. The formatter of the SDK uses the same limit.
- **The tracked contract:** the game sends `details` (`6.2.7.2`) once for each `revision` (`6.2.7.1`). A new connection while a contract is tracked gets them once too (from the SDK, not tested). The recordings have one revision, with its details in one single frame. The relay keeps the last details (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)).

### ListTriggerableActions

The request is empty. The response gives the actions of the action map of the game: the repeated field 1, each with the name (1), the category (2) and the flag `holdable` (3). The SDK contains the list of StarDeck, the official desktop program (`actions.toml`): 193 actions in 17 categories. They are `GAME_ACTIONS` in [gameActions.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/gameActions.ts) (decision 71 of the [architecture](./README.md#decisions)).

- Our test of 2026-12-18 (build 13459838, in the pilot seat) gave the same actions in the same order, except `foip_pushtotalk` and `foip_pushtotalk_proximity`. We did not test why.
- The push-to-talk of the game is `foip_pushtotalk`. A trigger of `push_to_talk` gives "unknown action".
- Seven actions are holdable: the two push-to-talk actions, `foip_viewownplayer`, `v_ifcs_speed_limiter_down`, `v_ifcs_speed_limiter_up`, `v_invoke_ping` and `v_scanning_trigger_scan`.

The test of 2026-11-21 (build 13248297) gave 112 actions in 11 categories:

| Category | Count | Actions |
| - | - | - |
| `lights_controller` | 3 | `v_lights`, `v_lights_off`, `v_lights_on` |
| `player` | 4 | `mobiglas`, `toggle_flashlight`, `v_starmap`, `visor_wipe` |
| `player_emotes` | 34 | `emote_agree`, `emote_angry`, `emote_atease`, `emote_attention`, `emote_blah`, `emote_bored`, `emote_bow`, `emote_burp`, `emote_cheer`, `emote_chicken`, `emote_clap`, `emote_come`, `emote_cry`, `emote_dance`, `emote_disagree`, `emote_failure`, `emote_flex`, `emote_flirt`, `emote_gasp`, `emote_gloat`, `emote_greet`, `emote_laugh`, `emote_launch`, `emote_point`, `emote_rude`, `emote_salute`, `emote_sit`, `emote_sleep`, `emote_smell`, `emote_taunt`, `emote_threaten`, `emote_wait`, `emote_wave`, `emote_whistle` |
| `seat_general` | 17 | `v_eject`, `v_emergency_exit`, `v_enter_remote_turret_1`, `v_enter_remote_turret_2`, `v_enter_remote_turret_3`, `v_light_amplification_off`, `v_light_amplification_on`, `v_light_amplification_toggle`, `v_operator_mode_cycle_back`, `v_operator_mode_cycle_forward`, `v_set_flight_mode`, `v_set_guns_mode`, `v_set_mining_mode`, `v_set_quantum_mode`, `v_set_refuel_mode`, `v_set_salvage_mode`, `v_set_scan_mode` |
| `spaceship_docking` | 1 | `v_toggle_docking_request` |
| `spaceship_general` | 11 | `v_close_all_doors`, `v_flightready`, `v_lock_all_doors`, `v_lock_all_ports`, `v_open_all_doors`, `v_self_destruct`, `v_toggle_all_doorlocks`, `v_toggle_all_doors`, `v_toggle_all_portlocks`, `v_unlock_all_doors`, `v_unlock_all_ports` |
| `spaceship_movement` | 27 | `v_atc_request`, `v_toggle_landing_system`, `v_deploy_landing_system`, `v_retract_landing_system`, `v_flight_advanced_hud_off`, `v_flight_advanced_hud_on`, `v_flight_advanced_hud_toggle`, `v_ifcs_toggle_gforce_safety`, `v_ifcs_gsafe_on`, `v_ifcs_gsafe_off`, `v_ifcs_proximity_assist_off`, `v_ifcs_proximity_assist_on`, `v_ifcs_proximity_assist_toggle`, `v_ifcs_reset_gmeter_max`, `v_ifcs_toggle_esp`, `v_ifcs_vector_decoupling_off`, `v_ifcs_vector_decoupling_on`, `v_ifcs_vector_decoupling_toggle`, `v_master_mode_cycle`, `v_master_mode_set_nav`, `v_master_mode_set_scm`, `v_transform_cycle`, `v_transform_deploy`, `v_transform_retract`, `v_vtol_off`, `v_vtol_on`, `v_vtol_toggle` |
| `spaceship_power` | 12 | `v_power_set_off`, `v_power_set_on`, `v_power_set_shields_off`, `v_power_set_shields_on`, `v_power_set_thrusters_off`, `v_power_set_thrusters_on`, `v_power_set_weapons_off`, `v_power_set_weapons_on`, `v_power_toggle`, `v_power_toggle_shields`, `v_power_toggle_thrusters`, `v_power_toggle_weapons` |
| `spaceship_quantum` | 1 | `v_toggle_qdrive_engagement` |
| `spaceship_radar` | 1 | `v_invoke_ping` (holdable) |
| `spaceship_target_hailing` | 1 | `v_target_hail` |

### TriggerGameAction

The request has the name of the action (`action_name`) and an optional hold time (`hold_ms`, a maximum of 10 seconds). The response has a status and a message. No response of our test of 2026-12-18 had a message.

| Value | Status | Test of 2026-12-18 (build 13459838) | Reason in the action result |
| - | - | - | - |
| 1 | OK | Each applied action, for example `v_lights_on` | (`applied`) |
| 2 | Unknown action | `does_not_exist`, `push_to_talk` | `unknown_action` |
| 3 | Action map not active | `emote_wave` in the pilot seat | `action_map_inactive` |
| 4 | Rate limited: the same action again within 200 ms, or a hold of this action that did not end | 9 of 11 calls of `v_lights_off` in 230 ms | `rate_limited` |
| 5 | Failed | Not seen | `failed` |
| 6 | Hold not allowed | `v_lights_on` with a hold time | `hold_not_allowed` |
| 7 | Filtered: the game blocks the action, for example during a cutscene, in a menu or while the pilot is incapacitated | Not seen | `filtered` |

A different value gives the reason `status_<value>`.

Test of 2026-11-21: `emote_wave` without a hold time gave `OK` with an empty message, and the character waved in the game. `Game.log` showed no line for the trigger.

On 5.0, the setting "Game Telemetry Actions" of the game turns the actions on and off, and each call needs the passphrase. Each program with the passphrase can trigger each listed action, also `v_self_destruct`.

## Game build

The interface gives no game build and no game environment: the messages have no field for them, the responses have no metadata, and there is no reflection.

The first lines of `Game.log` give the build number, the folder of the game environment and a file version:

```text
BackupNameAttachment=" Build(13248297) 21 Nov 26 (09 42 13)"  -- used by backup system
Executable: C:\Program Files\Roberts Space Industries\StarCitizen\PTU\Bin64\StarCitizen.exe
FileVersion: 5.0.202.10025
ProductVersion: 5.0.202.10025
```

The RSI Launcher calls LIVE, PTU and the others "Game Environment", and shows a version such as `5.0.0-ptu.13284307`. It gets this version from a web service of RSI: only its last part, the build number, is in the files of the game. `FileVersion` is not the version of the launcher. Other lines give a different environment value (`[Trace] Environment:   PTU`, but `PUB` on LIVE) and the shard (`New Shard Id: ptu_use1b_13248297_010`).

Each installation also has the file `build_manifest.id` (for example `StarCitizen/PTU/build_manifest.id`). It is JSON: the object `Data` has the fields `Branch`, `Version` and `RequestedP4ChangeNum` (the build number as a text), and others. `Version` has the value of `FileVersion`. Test of 2026-11-21: LIVE had `4.10.201.48085`, and PTU had `5.0.202.10025` with the build `13248297`. Both installations can use the same port, and the test could not read the path of the game process.

Decision 17 of the [architecture](./README.md#decisions) tells how each connector finds the game environment and the build number, and how the gRPC connector finds the game version (`Version`).

## Requirements for the gRPC connector

- It runs in the desktop companion (see [Browser access](#browser-access)). It is written in Rust and supports Windows and Linux (see [Decisions](./README.md#decisions)).
- It connects to `127.0.0.1` on the port of `USER.cfg` of the environment folder of the running game (decision 39 in [Decisions](./README.md#decisions)), from 1024 to 65535, else on the port 2942. It only reads `USER.cfg` (decision 60).
- It sends the passphrase of the owner with each call (see [Passphrase](#passphrase)). The desktop companion keeps the passphrase in the credential store of the operating system, like the refresh token (decision 36). After `UNAUTHENTICATED`, it asks the owner for the passphrase again, and does not try again with the same passphrase. The desktop companion has no setting for the port. The connector does not read the port from `Game.log` (see principle 14 in [Principles](./README.md#principles)).
- It is a pass-through (decision 47 in [Decisions](./README.md#decisions)): it does not decode the messages. It reads each message of `TelemetryStream` with the framing of gRPC (5 bytes before each message), with a limit of the size of a message, and uploads the message without the 5 bytes. The relay decodes the messages with the mapping of the game version (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)).
- While its switch is on (see [Local access layer](./README.md#local-access-layer)), it uploads the frames in compressed blocks (see [The gRPC connector](./README.md#the-grpc-connector)). A block obeys the limits of the gRPC connector in `catalog.json` of the [shared definitions](../../../remote-control-program-definitions/README.md).
- It passes each name of a game action from SAM to the game: the list of the actions belongs to SAM (decision 71). The game refuses an unknown name with `UNKNOWN_ACTION`. Only the release 0.3.0 has its own list and refuses a different name with `not_in_catalog`. It maps the status of the game to the result of the Remote Control Program: `OK` is `applied`, each other status is `failed` with the status as the reason.
- It connects again like the client of the SDK: after 1 second, then with the double delay each time up to 30 seconds, with a random difference of up to 20 %. After a refused passphrase and after `RESOURCE_EXHAUSTED`, it waits 1 second before the next call. The releases up to 0.3.0 try after 1 minute, after 2 more minutes, and then every 3 minutes.
- It tells the owner the reason when it gets no stream:

  | Status | State for the owner | Next try |
  | - | - | - |
  | `UNAUTHENTICATED` | The passphrase is wrong | With a new passphrase of the owner |
  | `UNAVAILABLE` before the first frame, with a connection to the server | The game has no passphrase yet | The normal delays |
  | `RESOURCE_EXHAUSTED` | – | After 1 second |
  | `UNIMPLEMENTED` (the tests of the SDK use it for a game that still loads) and each other status | Not connected | The normal delays |
- It leaves out each frame that is equal to the frame before it (see [The gRPC connector](./README.md#the-grpc-connector)). On 5.0, the header changes with each frame that the game builds, thus only a frame that the game sends twice is equal.

## Open questions

Tests can answer these questions:

- Do the life events come as the SDK documents them (see [#2287](https://github.com/simonknittel/sam/issues/2287))? Which event comes when the player leaves the game while downed?
- Which values does the game give for the hull and the shields with damage, for VTOL and transformation, for the boost while it is engaged, and for the CrimeStat?
- Does a new connection get the details of a contract that the player tracked before?
- Why did our test not get the two push-to-talk actions? Does the list of actions change with the situation (on foot, in a seat, in a ship)?

Only CIG can answer these questions:

- When does the interface come to LIVE?
- Will the interface supply the build number and the game environment (LIVE or PTU)?

## Test log

| Date | Game build | Test | Result |
| - | - | - | - |
| 2026-11-21 | PTU 5.0.202.10025, build 13248297 | TCP connection from WSL2 and from Windows | Connected |
| 2026-11-21 | PTU 5.0.202.10025, build 13248297 | Server reflection v1 and v1alpha, health service | `UNIMPLEMENTED` |
| 2026-11-21 | PTU 5.0.202.10025, build 13248297 | `TelemetryStream` for 3 seconds, on foot | 58 frames of 97 bytes, only `actor` |
| 2026-11-21 | PTU 5.0.202.10025, build 13248297 | `ListTriggerableActions` | 112 actions in 11 categories |
| 2026-11-21 | PTU 5.0.202.10025, build 13248297 | HTTP/1.1, gRPC-Web and a CORS preflight with `curl` | Refused (see [Browser access](#browser-access)) |
| 2026-11-21 | PTU 5.0.202.10025, build 13248297 | `TriggerGameAction` with `emote_wave` | `OK`, the character waved |
| 2026-11-29 | LIVE 4.10.201.48085, build 13220821 | `ListTriggerableActions` | `UNIMPLEMENTED` (status 12) |
| 2026-11-29 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` with two clients at the same time | Both got the full stream, `Game.log` showed `total=2` |
| 2026-11-29 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` for 15 minutes in a ship and on foot (see the [field map](#field-map-of-live-4103)) | 16 frames each second. A vehicle part without a hull health and without shield values. |
| 2026-11-29 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` inside the ship without a seat, in the turret, while firing and launching countermeasures, and with each system off and on | No location, no ammunition. The countermeasures, the power of the systems, the lights, the decoupled mode and the lamp of the master mode are in the frames. |
| 2026-11-29 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` for 1.5 minutes | Only on foot: frames of 97 bytes with only `actor`. The file has only 602 frames (less than 40 seconds) and stops in the middle of a frame. |
| 2026-11-29 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` for approximately 60 minutes: on foot, the pilot seat of an Anvil Hornet F7C-M Mk2, an EVA, and approximately 30 minutes of mining in the seat of a MISC Prospector in space (see the [field map](#field-map-of-live-4103)) | 62,289 frames. More than one weapon in the repeated field `4.4`. The EVA gave the locomotion 2 and no event. No quantum fuel, no crime stat, no shard, no party state and no mining data. |
| 2026-12-18 | PTU 5.0, build 13459838 | Calls without the passphrase, with a wrong one, and with `authorization: Bearer <passphrase>`; reflection and health service | `UNAUTHENTICATED` without a correct passphrase. Reflection and health: `UNIMPLEMENTED`. |
| 2026-12-18 | PTU 5.0, build 13459838 | `ListTriggerableActions` in the pilot seat | 191 actions in 17 categories |
| 2026-12-18 | PTU 5.0, build 13459838 | `TriggerGameAction` for the power, the lights, the doors, the master modes, the operator modes, the flight settings and the weapon settings, while `TelemetryStream` recorded (see the [field map](#field-map-of-50)) | Statuses 1, 2, 3, 4 and 6 (see [TriggerGameAction](#triggergameaction)) |
| 2026-12-18 | PTU 5.0, build 13459838 | `TelemetryStream` for approximately 10 minutes: the seat, on foot, a tracked contract, the take-off, a quantum jump, the main menu and back | 19 frames each second. Location, jurisdiction, armistice zone, quantum travel, game state. The details of the contract came in one frame only. In the main menu, no parts of the universe. |
| 2026-12-01 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` for 9 minutes: a quantum jump in the pilot seat of an Origin 325a, approximately 2 minutes in the main menu, and the stop of the game (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)) | 9,048 frames. `3.2.8.2.7.2` was on for the 308.5 seconds of the jump. In the main menu, the same frame 15 times each second. At the stop, a reset of the connection (`UNAVAILABLE`, no gRPC status). |

The tests of 2026-12-18 used the same method with the passphrase. The tests used Python with `grpcio` 1.71.0 and raw calls: the client sent and decoded the bytes of the protobuf wire format without generated code, because the server has no reflection. The tests of 2026-11-29 and 2026-12-01 used no definitions of other sources: the recorder of the repository of the desktop companion wrote each message, and a decoder of the wire format read them.
