# The gRPC interface of the game client

The Star Citizen game client can start a local gRPC server. Since Star Citizen 5.0, the game calls it "Game Telemetry", and the UIs of SAM and of the desktop companion use this name. The [gRPC connector](./README.md#the-grpc-connector) of the Remote Control Program uses it. Cloud Imperium Games (CIG) has not documented the interface. This document collects all that we learn about it.

> [!IMPORTANT]
> In 2026-12, the PTU 5.0 has Game Telemetry with its own settings in the game, a passphrase, more data and 191 triggerable actions (build 13459838, see [Field map of the PTU 5.0](#field-map-of-the-ptu-50)). LIVE 4.10.3 has the older server without a passphrase and without the actions. The desktop companion supports only 5.0: the owner accepted on 2026-12-18 that LIVE 4.10.3 stops working. CIG has not spoken openly about the interface. Thus each finding in this document describes the status quo of one build at the date of its test (see [Test log](#test-log)). CIG can change or remove the interface with each build.

Rules for this document:

- Give the date and the game build of each finding (see [Test log](#test-log)).
- Mark each statement that comes only from a community source, and that we did not test.
- Describe what the tests show. Do not guess the plans of CIG.

## Summary

| Topic | Finding |
| - | - |
| Endpoint | `127.0.0.1:2942`, only on the loopback address. 5.0: the setting "Local Services Access" of the game can also open it to the network (not tested). |
| Transport | gRPC over HTTP/2 without TLS (prior knowledge). 5.0: each call needs the passphrase of the game (see [Passphrase](#passphrase)). LIVE 4.10.3: no authentication. |
| Enable | 5.0: the settings of the game (see [Enable Game Telemetry](#enable-game-telemetry)). LIVE 4.10.3: lines in `USER.cfg`. |
| Discovery | No server reflection, no health service, no metadata (also on 5.0 on 2026-12-18) |
| Service | `sc.game.telemetry.v1.GameTelemetryService` |
| Calls | `TelemetryStream` (server-streaming, approximately 16 frames each second on LIVE and 19 on the PTU). On the PTU also `ListTriggerableActions` (191 actions in build 13459838) and `TriggerGameAction`. |
| Actions | LIVE 4.10.3: none (`ListTriggerableActions` gives `UNIMPLEMENTED`). PTU 5.0: they work (see [TriggerGameAction](#triggergameaction)). |
| Clients | More than one client gets the full stream at the same time. |
| Main menu, stop | LIVE 4.10.3: in the main menu, the stream repeats the last frame of the universe. 5.0: the frames in the main menu have no parts of the universe. When the game stops, the connection resets without a gRPC status (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)). |
| Game build | Not in the interface. The desktop companion finds the build of the running game itself (see [Game build](#game-build)). |
| Browser | No access. A native program on the machine is necessary. |

## Enable Game Telemetry

Star Citizen 5.0 (PTU build 13459838, 2026-12-18) has its own settings: Options → "Comms, FOIP, VR & Head Tracking", at the bottom of the list:

| Setting | Values | Meaning |
| - | - | - |
| Local Services Access | Local Only, External | "External" lets each computer of the network read the data and trigger actions (not tested). |
| Game Telemetry | Yes, No | The game sends its data to local programs. |
| Game Telemetry Actions | Yes, No | Local programs can trigger the actions of the game. |
| Game Telemetry Debug Info | Yes, No | The frames contain the debug part (field `9.5`, see [Field map of the PTU 5.0](#field-map-of-the-ptu-50)). |
| Game Telemetry Passphrase | A button with the passphrase | A click copies the passphrase. |
| New Game Telemetry Passphrase | Regenerate | Makes a new passphrase. The connected programs need the new passphrase. |

The desktop companion does not change `USER.cfg` any more: the owner turns on Game Telemetry in the settings of the game, and gives the passphrase to the desktop companion (decision 60 of the [architecture](./README.md#decisions)).

### Passphrase

Tested on the PTU 5.0 (build 13459838) on 2026-12-18:

- Each call (`TelemetryStream`, `ListTriggerableActions`, `TriggerGameAction`) needs the metadata `authorization: Bearer <passphrase>`.
- Without the metadata, with a wrong passphrase, or with the passphrase without `Bearer `, the game answers `UNAUTHENTICATED` (status 16) with the details `Missing or wrong telemetry passphrase. Send 'authorization: Bearer <passphrase>'.`
- The passphrase of the test had three English words with `-` between them. Community source (not tested): the game makes it when the owner turns on Game Telemetry the first time, keeps it in the profile, and accepts an own passphrase of up to 128 characters.
- Not tested: whether a new passphrase ends the open streams at once.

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

Not tested (community sources):

- The environment variable `GRPC_CLIENT_SERVER_ENABLED=true` in the environment of the game ([ShipBit/wingman-ai#521](https://github.com/ShipBit/wingman-ai/pull/521), LIVE 4.10.2).
- The console variable `grpc.client.server.external 0` ([zolij/sc-telemetry-gateway](https://github.com/zolij/sc-telemetry-gateway)).
- The console variable `server.game.telemetry.trigger.actions.enabled = 1` as an opt-in for actions ([zoomphoto/Star-Citizen-Telemetry](https://github.com/zoomphoto/Star-Citizen-Telemetry)). The test build applied actions without it.
- Other console variables: `server.game.telemetry.stream.interval.ms`, `server.game.telemetry.trigger.debounce.ms`, `server.game.telemetry.test.data` (zoomphoto).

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

The message definitions come from community extractions of the game files. The test matched them for the `actor` frame, the list of actions and the result of a trigger.

- [zoomphoto/Star-Citizen-Telemetry](https://github.com/zoomphoto/Star-Citizen-Telemetry): the stream and the action calls. The script `extract_sc_protos.py` extracts the definitions from the game files.
- [zolij/sc-telemetry-gateway](https://github.com/zolij/sc-telemetry-gateway): only the stream, extracted from PTU `5.0.202.205`.

These definitions are only a part of the research. No mapping of the relay uses them: the source of a mapping is the field map of our own recordings (decision 49 of the [architecture](./README.md#decisions)).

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
- `TelemetryStreamResponse` has the fields 3 to 8. A frame contains only the parts that apply at that time. On foot, a frame contains only `actor` and has 95 to 97 bytes. In a powered ship, a frame has 436 to 442 bytes. The fields 1, 2, 7 and 8 did not occur.
- Proto3 does not send a field with its default value (0, false, an empty text). Thus an absent number is 0, and an absent flag is false.

| Field | Content (from the definitions) | Seen in the test |
| - | - | - |
| `actor` (6) | `vitals`: health, oxygen, hunger, thirst and body temperature (each with a current value and a maximum), heart rate, gravity, pressure, intoxication level. `state`: locomotion (on foot, EVA, seated), crew role, seat name, wallet balance (`uec_balance`). `environment`: external temperature, ambient radiation, breathable atmosphere. | Yes, on foot |
| `vehicle` (3) | Name, class name, manufacturer, type, lights, doors (open state and lock state), warning lights (`annunciators`), flight (landed, landing gear, VTOL, flight settings, instruments such as speed, hydrogen fuel, quantum fuel, g-meter, boost, altitude and heading), power, shields, health, master mode. | No |
| `weapons` (4) | Weapon settings, the preset, the weapons (name, powered, ready to fire), the countermeasures. | No |
| `events` (5) | Spawn, death, downed, respawn, "enter seat", "leave seat". Community source: in the tests of Wingman AI, only "enter seat" and "leave seat" occurred. | No |
| `force_feedback` (7) | Values for force feedback devices. | No |
| `turret` (8) | Light amplification. | No |

The definitions contain no state of the in-game party.

The vehicle part (`vehicle`) exists only while the player sits in a powered vehicle. After the power off, it disappears also while the player still sits in the seat.

#### Main menu and stop of the game

Test of 2026-12-01 (LIVE 4.10.3): a recording of 9 minutes with a quantum jump in the pilot seat, approximately 2 minutes in the main menu, and the stop of the game. `Game.log` of the same session gives the times of the game.

- **Main menu:** the stream does not end. It repeats the last frame of the universe without a change, 15 frames each second (each 66 or 67 ms), until the game stops. In the test, the stream repeated the last frame 2,079 times in 139 seconds. Thus the frames still show the player in the pilot seat (locomotion 3, crew role 1), the vehicle part with the power on, the weapons, the vitals and the wallet balance. No field tells that the game is in the main menu. A client can see the main menu only from the equal frames.
- The frames stopped changing when the game disconnected from the game server: the last changed frame came 0.6 seconds before `Channel Disconnected` in `Game.log`.
- In the universe, the heart rate (`6.1.7`) changes approximately each second. In all recordings, equal frames in the universe came in sequence for a maximum of approximately 1 second (20 frames). One exception: the 60-minute recording of 2026-11-29 has 738 equal frames (approximately 43 seconds) at the end of the EVA. After them, the player was on foot with a heart rate of exactly 60. The recording does not show the cause.
- **Stop of the game:** the stream sent frames until the quit (`SystemQuit` in `Game.log`). 0.4 seconds after the last frame, the connection reset. The server sent no gRPC status and no trailers: the client library gave `UNAVAILABLE` (status 14) with `recvmsg:Connection reset by peer`. `Game.log` showed no `Client disconnected` line. Thus the stop is not a normal end of the call: the process of the game ends, and the connection resets.

#### Field map of LIVE 4.10.3

The decode of the recordings of 2026-11-29 without definitions: the paths are field numbers, and the names are our names. This field map was the source of mapping version 1 of the relay, which is retired (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)). The recordings are an Aegis Tiburon in a hangar of Checkmate: power, lights, landing gear, take-off, flight with boost, NAV mode and SCM, a quantum jump, the landing, the power off, the leave of the seat, the helmet, on foot, collisions with the shields off, a repair, a restock and a refuel, a grenade, a heal and a drink. The [shared test data](../../../remote-control-program-fixtures/README.md#grpc-frames) contains frames of these situations. A later recording of the same day (approximately 60 minutes) adds the player on foot, the pilot seat of an Anvil Hornet F7C-M Mk2, an EVA, and approximately 30 minutes of mining in the seat of a MISC Prospector in space. The shared test data contains no frames of it. A recording of 2026-12-01 (9 minutes) adds a quantum jump of approximately 5 minutes in the pilot seat of an Origin 325a, the main menu and the stop of the game (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)).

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
| `4.4[n].3` | flag | Probably "ready to fire": the community definitions of the PTU test (see [Service and calls](#service-and-calls)) name "ready to fire" after the name and the power. This guess comes from these definitions, not from the recordings. Never on for the laser beam of the Tiburon. In the Prospector, it was on for the first 7 minutes, and then 12 times for less than 3 seconds. |
| `4.4[n].4` | flag | Always on. Not clear. |
| `4.5[n].1` / `4.5[n].2` | enum / integer | The countermeasures: type 1 decoys, type 2 noise, with the count that is left (each launch takes 2). Only the pilot seat has the counts. In the turret, the types come without a count. |
| `5.1.1` | enum | An event: 3 when the vehicle part appears for the seat of the player, 4 when it disappears. Not each time: in the recordings, 3 came at 3 of 7 appearances, and 4 at 6 of 7 disappearances. |

LIVE 4.10.3 gives no hull health, no health of the components, no shield values, no power distribution, no ammunition (no field changed while the laser and the ballistic cannon fired), no manufacturer (`3.2.3` is always absent), no doors (`3.2.6` is always absent), no quantum fuel and no location (also not inside a vehicle without a seat). No field changed during the collisions with the shields off.

The community definitions of the PTU test (see [Service and calls](#service-and-calls)) name the quantum fuel. It is probably `3.2.8.3.3`: in the order of these definitions, it comes after the hydrogen fuel (`3.2.8.3.2`) and before the g-load (`3.2.8.3.4`). This guess comes from these definitions, not from the recordings. No recording contains `3.2.8.3.3`, also not the quantum jumps of the Tiburon, the Prospector and the 325a. The recordings also show no crime stat, no shard, no state of the in-game party and no mining data. During the mining in the Prospector, no new field occurred.

#### Field map of the PTU 5.0

The decode of our own recordings of 2026-12-18 (PTU 5.0, build 13459838, shard `ptu_use1b_13459838_010`) without definitions, like the [field map of LIVE 4.10.3](#field-map-of-live-4103). The recordings: the pilot seat of an RSI Apollo Medivac in a hangar of Levski (Nyx), with triggers of the actions of the power, the lights, the doors, the master modes, the operator modes, the flight settings and the weapon settings one by one; then approximately 10 minutes of the owner: the seat left, on foot, a contract tracked in the mobiGlas, the take-off, a quantum jump in NAV mode, the main menu, and back into the universe. This field map is the source of mapping version 2 of the relay (start version `5.0`, see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)). "Test" tells how we know the meaning. The fields that are "not clear" are not in the states (decision 40), but they are in the raw frames.

A frame has the fields 1, 3, 4, 5, 6 and 9. In the hangar with the debug info, a frame has approximately 830 bytes. Changes against LIVE 4.10.3: the vehicle name `3.2.1` is the display name without an entity id, `3.2.8.2.7` is the speed limiter (on LIVE 4.10.3 it was on only during quantum jumps), the master mode has its own field `3.2.12.1`, and in the main menu the frames have no parts of the universe (the stream does not repeat the last frame).

| Path | Type | Meaning | Test |
| - | - | - | - |
| `1.1` | integer | A frame counter of the game: it increases with the frames per second of the game (48 each second at 48 FPS) | Compared with `9.5.1` |
| `1.2` | integer | The time of the frame, Unix time in milliseconds (the clock of the machine) | Compared with the clock |
| `3.2.1` | text | The display name of the vehicle, for example `RSI Apollo Medivac`. No entity id. | Seen |
| `3.2.2` | text | The class name, for example `RSI_Apollo_Medivac` | Seen |
| `3.2.3` | text | The manufacturer, for example `Roberts Space Industries` | Seen |
| `3.2.4` | enum | Always 1. Not clear. | — |
| `3.2.5` | flag | Lights on | `v_lights_on`, `v_lights_off` |
| `3.2.6.1` | enum | The doors: 1 open, 2 closed | `v_open_all_doors`, `v_close_all_doors` |
| `3.2.6.2` | enum | Always 1. `v_lock_all_doors` and `v_unlock_all_doors` gave no change. Not clear. | — |
| `3.2.7.1` to `3.2.7.10` | enums | Lamps. `3.2.7.2` weapons, `3.2.7.3` thrusters, `3.2.7.4` shields (2 off, 6 while it changes, 1 or 4 on), `3.2.7.6` master mode (1 NAV, 2 SCM). The others are not clear. | `v_flightready`, the power actions |
| `3.2.8.1.1` | flag | Landed. Off after the take-off. | Take-off |
| `3.2.8.1.2` | enum | The landing gear: 3 down, 4 while it moves, 1 up | Take-off |
| `3.2.8.2.1.1`, `.2` | flags | Coupled flight (probably `.1` the setting and `.2` active). Both off in decoupled mode. | `v_ifcs_vector_decoupling_toggle` |
| `3.2.8.2.3.1`, `.2` | flags | Gravity compensation | `v_ifcs_gravity_compensation_off`, `_on` |
| `3.2.8.2.4.1`, `.2` | flags | G-safe (`.2` only with power of the thrusters) | `v_ifcs_gsafe_off`, `_on` |
| `3.2.8.2.5.1`, `.2` | flags | Sticky throttle (both off: the normal throttle) | `v_ifcs_throttle_set_sticky`, `_normal` |
| `3.2.8.2.7.1`, `.2` | flags | Speed limiter | `v_ifcs_speed_limiter_off`, `_on` |
| `3.2.8.2.8.1` | flag | Probably the proximity assist: it went off 60 ms after `v_ifcs_proximity_assist_toggle`, but the next toggles and `_on` gave no change. Not clear. | One change only |
| `3.2.8.2.12` | flag | Advanced HUD | `v_flight_advanced_hud_on`, `_toggle` |
| `3.2.8.2.16.1`, `.2` | flags | Wind compensation | `v_ifcs_wind_compensation_off`, `_on` |
| `3.2.8.2.19` | flag | Light amplification | `v_light_amplification_on`, `_off` |
| `3.2.8.2.2`, `.6`, `.9`, `.10`, `.11`, `.15`, `.17`, `.18` | flags | Not clear. The actions of the stability, the command mode, the core and the ESP gave no change. | — |
| `3.2.8.3.1` | float | Speed in m/s | As on LIVE 4.10.3 |
| `3.2.8.3.2` | float | Hydrogen fuel, a ratio. Only with power of the thrusters. | As on LIVE 4.10.3 |
| `3.2.8.3.3` | float | Comes with the hydrogen fuel. 1.0 in all frames, also during a quantum jump. Probably the quantum fuel, not clear. | — |
| `3.2.8.3.4.1` | float | G-load. Only with power of the thrusters. | As on LIVE 4.10.3 |
| `3.2.8.3.5.3` | float | Boost capacity, a ratio | As on LIVE 4.10.3 |
| `3.2.8.3.7` | float | Altitude above the ground in m | As on LIVE 4.10.3 |
| `3.2.8.3.4.2`, `3.2.8.3.8`, `3.2.8.3.9`, `3.2.8.3.10` | floats | As on LIVE 4.10.3: not clear (probably the vertical speed, the air density and the heading) | — |
| `3.2.9.1`, `.2`, `.3` | flags | Power: main, thrusters, weapons | The power actions |
| `3.2.9.8`, `.9` | flags | Power of the shields (both) | `v_power_set_shields_off`, NAV mode |
| `3.2.9.4`, `.5`, `.7` | flags | Not clear. `.7` went on with `v_flightready` and stayed on. | — |
| `3.2.10.1` | float | Shields, a ratio of all shields. Absent at 0. It rose from 0 to 1 in approximately 30 seconds after the power-up, and fell in NAV mode. | `v_flightready`, master modes |
| `3.2.10.2` | packed floats | Shields, a ratio for each shield face: a length-delimited field with 4 bytes (a little-endian float) for each face. The Apollo has one face. A decoder without definitions can read these 4 bytes as text or as a message by mistake. | Like `3.2.10.1` |
| `3.2.11` | float | Hull health, a ratio (1.0; not tested with damage) | Seen |
| `3.2.12.1` | enum | The master mode: 1 NAV, 2 SCM | `v_master_mode_set_nav`, `_scm` |
| `3.2.12.2` | flag | Off for 0.2 to 8 seconds after a change of the master mode, then on. Not clear. | — |
| `3.2.13.1` | enum | Quantum travel: 1 off (no power of the quantum drive), 2 idle, 3 aligning, 4 traveling, 5 cooldown | Quantum jump |
| `3.2.13.2` | float | The spool of the quantum drive, a ratio. Only in NAV mode. | Quantum jump |
| `3.2.13.3` | float | The calibration, a ratio. From the selection of a destination. | Quantum jump |
| `3.2.13.4.1`, `.2` | texts | The destination: an id, for example `AsteroidClusterBase_Nyx_Social_Keeger_004`, and its name, for example `People's Service Station Lambda` | Quantum jump |
| `3.2.13.5` | float | The time to the arrival in seconds. It falls approximately 1 each second. | Quantum jump |
| `3.2.13.6` | double | The distance to the destination in m (62 million km in the test). Wire type 1 (8 bytes). | Quantum jump |
| `4.1.2` | flag | Weapon UI scale | `v_weapon_ui_scale_on`, `_off` |
| `4.1.3` | flag | Precision lines of the PIP | `v_weapon_pip_prec_line_on`, `_off` |
| `4.1.4` | flag | Staggered fire | `v_weapon_staggered_fire_on`, `_off` |
| `4.1.5` | flag | PIP mode lag (off: lead) | `v_weapon_pip_set_lag`, `_lead` |
| `4.1.6` | flag | PIP single (off: combined weapon group) | `v_weapon_pip_combination_type_set_single`, `_combined_weapon_group` |
| `4.1.7` | flag | PIP fade | `v_weapon_pip_fade_on`, `_off` |
| `4.1.8` | flag | Gimbals locked | `v_weapon_gimbals_state_set_locked`, `_unlocked` |
| `4.4[n].1` | text | A weapon with its entity id, for example `KLWE_LaserRepeater_S4_902047002432` | As on LIVE 4.10.3 |
| `4.4[n].2` | flag | The weapon has power | Power of the weapons |
| `4.4[n].3` | flag | Ready to fire: off in the operator mode "scanning", on in "guns" | `v_set_scan_mode`, `v_operator_mode_cycle_forward` |
| `4.4[n].4` | flag | Always on. Not clear. | — |
| `4.5[n].1`, `.2` | enum, integer | Countermeasures: the type (1 decoys, 2 noise) and the count | As on LIVE 4.10.3 |
| `5.1.1` | enum | An event: 3 in the frame where the player sat down in the pilot seat | Seen once |
| `6.1.*` | | The vitals, as on LIVE 4.10.3 | Seen |
| `6.2.1` to `6.2.4` | | Locomotion, crew role, seat name, wallet balance, as on LIVE 4.10.3. The crew role is absent on foot. | Seen |
| `6.2.5` | enum | The operator mode: 3 guns, 4 missiles, 6 scanning, 8 quantum (in NAV mode). Absent on foot. `v_set_mining_mode`, `v_set_salvage_mode`, `v_set_refuel_mode` and `v_set_flight_mode` gave no change in the Apollo. | `v_set_scan_mode`, `v_operator_mode_cycle_forward`, master modes |
| `6.2.6.1[n].1`, `.2` | texts | The location, from the system down to the area: an id and a name, for example `Nyx_Levski` and `Levski`. In space only the system. | Hangar, flight |
| `6.2.6.2.1`, `.2` | texts | The jurisdiction: an id and a name, for example `UnclaimedSpace` and `Ungoverned`, or `PeoplesAlliance` and `People's Alliance` | Flight |
| `6.2.6.3` | flag | In an armistice zone. On after the take-off near Levski, off with a short flicker at the edge of the zone. Off in the hangar. | Flight |
| `6.2.7.1` | integer | 1 while a contract is tracked. Absent after the return from the main menu. | mobiGlas |
| `6.2.7.2.1` to `.3` | texts | The tracked contract: an id (a UUID), the title and the contract giver. Only in the one frame where the contract became tracked (see below). | mobiGlas |
| `6.2.7.2.4.1` | text | The current objective, for example `Go to Glaciem Ring Cluster` | mobiGlas |
| `6.2.7.2.6` | integer | 1. Probably the count of the objectives. Not clear. | — |
| `6.2.9` | text | The handle of the player | Seen |
| `6.3.*` | | The environment, as on LIVE 4.10.3 | Seen |
| `9.1` | enum | The game state: 1 main menu, 2 loading, 3 in the universe | Main menu and back |
| `9.3` | text | The game mode: `SC_Default` in the universe, `SC_Frontend` in the main menu. Absent while loading. | Main menu and back |
| `9.5.1` | float | Frames per second | Debug info |
| `9.5.2` | float | Frame time in ms (1000 / FPS) | Debug info |
| `9.5.3`, `9.5.4`, `9.5.5` | floats | Probably the time of the main thread, the render thread and the GPU in ms (18, 5 and 9 at a frame time of 21 ms). The names come from the community post that the owner gave. | Debug info |
| `9.5.6.1`, `.2` | integers | Video memory: used and budget, probably in MB (10,241 of 23,374) | Debug info |
| `9.5.7.1` | float | Ping in ms | Debug info |
| `9.5.7.3`, `.4` | integers | Probably the bandwidth in and out. Unit not clear. | Debug info |
| `9.5.8.1` | float | Frames per second of the server | Debug info |
| `9.5.8.2`, `.3` | floats | Not clear (76 to 101 at 12 server FPS) | — |
| `9.5.9` | integer | The universe time of the game. It increases approximately 5,500 each second. Unit not clear. | Debug info |
| `9.5.10` | text | The shard, for example `ptu_use1b_13459838_010` | Debug info |

The debug part `9.5` changes approximately once each second, and only the setting "Game Telemetry Debug Info" gives it. Not seen yet: a crime stat, the field "menu open" (the mobiGlas gave no change in `9`), the end time of a contract, the downed state and the death.

The tracked contract is a special case: `6.2.7.2` came in one single frame, and the next frames had only `6.2.7.1`. A new connection while a contract is tracked does not get the details. Thus the relay keeps the last details of each runtime while `6.2.7.1` stays (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)).

### ListTriggerableActions

The request is empty. The response gives the actions of the action map of the game: the repeated field 1, each with the name (1), the category (2) and the flag `holdable` (3). Our test of 2026-12-18 (build 13459838, in the pilot seat) gave 191 actions in 18 categories. They are `GAME_ACTIONS` in [gameActions.ts](../../../pnpm-monorepo/packages/domain/src/remoteControlProgram/gameActions.ts). Five actions are holdable: `foip_viewownplayer`, `v_ifcs_speed_limiter_down`, `v_ifcs_speed_limiter_up`, `v_invoke_ping` and `v_scanning_trigger_scan`. `push_to_talk` is not in the list, and a trigger of it gives "unknown action".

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

- The request has the name of the action (`action_name`) and an optional hold time in milliseconds (`hold_ms`).
- The response has a status and a message.

The wire format (our test of 2026-12-18): the request has the name in field 1 and the hold time in milliseconds in field 2. The response has the status in field 1. No response of the test had a message.

| Value | Status | Test of 2026-12-18 (build 13459838) | Reason in the action result |
| - | - | - | - |
| 1 | OK | Each applied action, for example `v_lights_on` | (`applied`) |
| 2 | Unknown action | `does_not_exist`, `push_to_talk` | `unknown_action` |
| 3 | Action map not active | `emote_wave` in the pilot seat | `action_map_inactive` |
| 4 | Rate limited | The same action again within approximately 200 ms (9 of 11 calls of `v_lights_off` in 230 ms) | `rate_limited` |
| 5 | Probably "failed" (only the community definitions of 2026-11 name it) | Not seen | `failed` |
| 6 | Hold not allowed | `v_lights_on` with a hold time | `hold_not_allowed` |
| 7 | Probably "filtered" (only the community definitions of 2026-11 name it) | Not seen | `filtered` |

A different value gives the reason `status_<value>`.

Test of 2026-11-21: `emote_wave` without a hold time gave `OK` with an empty message, and the character waved in the game. `Game.log` showed no line for the trigger.

`USER.cfg` did not contain `server.game.telemetry.trigger.actions.enabled`. Thus, in the test build, each local program can trigger each listed action as soon as the server is on, also `v_self_destruct`. On 5.0, the setting "Game Telemetry Actions" of the game turns the actions on and off, and each call needs the passphrase. Each program with the passphrase can trigger each listed action, also `v_self_destruct`.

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
- It connects to `127.0.0.1` on the port of `USER.cfg` of the environment folder of the running game (decision 39 in [Decisions](./README.md#decisions)), else on the port 2942. It only reads `USER.cfg` (decision 60).
- It sends the passphrase of the owner with each call (see [Passphrase](#passphrase)). The desktop companion keeps the passphrase in the credential store of the operating system, like the refresh token (decision 36). After `UNAUTHENTICATED`, it asks the owner for the passphrase again, and does not try again with the same passphrase. The desktop companion has no setting for the port. The connector does not read the port from `Game.log` (see principle 14 in [Principles](./README.md#principles)).
- It is a pass-through (decision 47 in [Decisions](./README.md#decisions)): it does not decode the messages. It reads each message of `TelemetryStream` with the framing of gRPC (5 bytes before each message), with a limit of the size of a message, and uploads the message without the 5 bytes. The relay decodes the messages with the mapping of the game version (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)).
- While its switch is on (see [Local access layer](./README.md#local-access-layer)), it uploads the frames in batches (see [The gRPC connector](./README.md#the-grpc-connector)). A batch obeys the limits of the gRPC connector in `catalog.json` of the [shared definitions](../../../remote-control-program-definitions/README.md).
- It triggers only the game actions of the catalog (planned, [#2292](https://github.com/simonknittel/sam/issues/2292)). It maps the status of the game to the result of the Remote Control Program: `OK` is `applied`, each other status is `failed` with the status as the reason.
- It tries to connect 1 second after its start, and then in a cycle: after 1 minute, after 2 more minutes, then every 3 minutes. The end of a connection (for example when the game client quits) starts the cycle again.
- In the main menu, the stream repeats the last frame (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)). The connector leaves out these frames (see [The gRPC connector](./README.md#the-grpc-connector)), thus it uploads nothing until the first frame that differs. The connection stays open.

## Open questions

Each answer can change with the next build of the PTU.

Tests can answer these questions:

- Which events occur in `events`, and when does LIVE 4.10.3 send the values 3 and 4? An EVA gave no event (2026-11-29). Not tested yet: downed, dead and the respawn (see [#2287](https://github.com/simonknittel/sam/issues/2287)).
- Does the stream also repeat the last frame in other states outside of the universe, for example on a loading screen, after a death or at a disconnect from the game server (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game))?
- What is the meaning of the enums and the flags of the vehicle and of the weapons (see the [field map](#field-map-of-live-4103))? For example: is `4.4[n].3` "ready to fire"?
- How do the frames of the PTU 5.0 differ from LIVE 4.10.3 (see [#2286](https://github.com/simonknittel/sam/issues/2286))?
- Does the list of actions of the PTU change with the situation (on foot, in a seat, in a ship)?
- When does the game answer `RATE_LIMITED` or `FILTERED`?
- Does the opt-in variable for actions exist, and can it turn the actions off?

Only CIG can answer these questions:

- When does the interface come to LIVE, and with which calls?
- Will the interface supply the build number and the game environment (LIVE or PTU)?
- Do the terms of service permit the use of the interface by a third-party program?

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
| 2026-12-18 | PTU 5.0, build 13459838 | `ListTriggerableActions` in the pilot seat | 191 actions in 18 categories |
| 2026-12-18 | PTU 5.0, build 13459838 | `TriggerGameAction` for the power, the lights, the doors, the master modes, the operator modes, the flight settings and the weapon settings, while `TelemetryStream` recorded (see the [field map](#field-map-of-the-ptu-50)) | Statuses 1, 2, 3, 4 and 6 (see [TriggerGameAction](#triggergameaction)) |
| 2026-12-18 | PTU 5.0, build 13459838 | `TelemetryStream` for approximately 10 minutes: the seat, on foot, a tracked contract, the take-off, a quantum jump, the main menu and back | 19 frames each second. Location, jurisdiction, armistice zone, quantum travel, game state. The details of the contract came in one frame only. In the main menu, no parts of the universe. |
| 2026-12-01 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` for 9 minutes: a quantum jump in the pilot seat of an Origin 325a, approximately 2 minutes in the main menu, and the stop of the game (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)) | 9,048 frames. `3.2.8.2.7.2` was on for the 308.5 seconds of the jump. In the main menu, the same frame 15 times each second. At the stop, a reset of the connection (`UNAVAILABLE`, no gRPC status). |

The tests of 2026-12-18 used the same method with the passphrase. The tests used Python with `grpcio` 1.71.0 and raw calls: the client sent and decoded the bytes of the protobuf wire format without generated code, because the server has no reflection. The tests of 2026-11-29 and 2026-12-01 used no definitions of other sources: the recorder of the repository of the desktop companion wrote each message, and a decoder of the wire format read them.
