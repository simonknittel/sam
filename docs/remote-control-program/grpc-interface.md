# The gRPC interface of the game client

The Star Citizen game client can start a local gRPC server. The [gRPC connector](./README.md#the-grpc-connector) of the Remote Control Program uses it. Cloud Imperium Games (CIG) has not documented the interface. This document collects all that we learn about it.

> [!IMPORTANT]
> In 2026-11, the gRPC server is in LIVE 4.10.3 without the triggerable actions, and in the PTU 5.0 with them. CIG has not spoken openly about the interface. Thus each finding in this document describes the status quo of one build at the date of its test (see [Test log](#test-log)). CIG can change or remove the interface with each build.

Rules for this document:

- Give the date and the game build of each finding (see [Test log](#test-log)).
- Mark each statement that comes only from a community source, and that we did not test.
- Describe what the tests show. Do not guess the plans of CIG.

## Summary

| Topic | Finding |
| - | - |
| Endpoint | `127.0.0.1:2942`, only on the loopback address |
| Transport | gRPC over HTTP/2 without TLS (prior knowledge), no authentication |
| Discovery | No server reflection, no health service, no metadata |
| Service | `sc.game.telemetry.v1.GameTelemetryService` |
| Calls | `TelemetryStream` (server-streaming, approximately 16 frames each second on LIVE and 19 on the PTU). On the PTU also `ListTriggerableActions` (112 actions) and `TriggerGameAction`. |
| Actions | LIVE 4.10.3: none (`ListTriggerableActions` gives `UNIMPLEMENTED`). PTU 5.0: they work. `emote_wave` gave the status `OK`, and the character waved in the game. |
| Clients | More than one client gets the full stream at the same time. |
| Main menu, stop | In the main menu, the stream repeats the last frame of the universe. When the game stops, the connection resets without a gRPC status (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)). |
| Game build | Not in the interface. The desktop companion finds the build of the running game itself (see [Game build](#game-build)). |
| Browser | No access. A native program on the machine is necessary. |

## Enable the server

Tested on LIVE and on the PTU: these lines in `USER.cfg` in the folder of the game environment (for example `StarCitizen/PTU/USER.cfg`). Spaces around `=` also work. The desktop companion checks these lines in each environment folder, and can add them (see [Desktop companion](./README.md#desktop-companion)).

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
- There is no authentication. Each local program can connect.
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

The decode of the recordings of 2026-11-29 without definitions: the paths are field numbers, and the names are our names. This field map is the source of mapping version 1 of the relay (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)). The recordings are an Aegis Tiburon in a hangar of Checkmate: power, lights, landing gear, take-off, flight with boost, NAV mode and SCM, a quantum jump, the landing, the power off, the leave of the seat, the helmet, on foot, collisions with the shields off, a repair, a restock and a refuel, a grenade, a heal and a drink. The [shared test data](../../remote-control-program-fixtures/README.md#grpc-frames) contains frames of these situations. A later recording of the same day (approximately 60 minutes) adds the player on foot, the pilot seat of an Anvil Hornet F7C-M Mk2, an EVA, and approximately 30 minutes of mining in the seat of a MISC Prospector in space. The shared test data contains no frames of it. A recording of 2026-12-01 (9 minutes) adds a quantum jump of approximately 5 minutes in the pilot seat of an Origin 325a, the main menu and the stop of the game (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)).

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

#### Values of the PTU 5.0

Values of the test, on foot: health 100 of 100, oxygen 1 of 1, hunger 100 of 100, thirst 100 of 100, body temperature 36.5 (maximum 100), heart rate approximately 60 and increasing, gravity 1.0, pressure 1.0, external temperature 21.0, breathable atmosphere, locomotion "on foot". The wallet balance was in the frame. Its value is not in this document.

### ListTriggerableActions

The request is empty. The response gives the actions of the action map of the game. Each action has a name, a category and the flag `holdable`. The test build gave 112 actions in 11 categories:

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

| Status | Meaning (from the name, not tested except `OK`) |
| - | - |
| `TRIGGER_GAME_ACTION_STATUS_OK` | The game applied the action. |
| `TRIGGER_GAME_ACTION_STATUS_UNKNOWN_ACTION` | The game does not know the name. |
| `TRIGGER_GAME_ACTION_STATUS_MAP_INACTIVE` | The action map of the action is not active (for example a ship action on foot). |
| `TRIGGER_GAME_ACTION_STATUS_RATE_LIMITED` | Too many triggers in a short time. |
| `TRIGGER_GAME_ACTION_STATUS_FAILED` | The game could not apply the action. |
| `TRIGGER_GAME_ACTION_STATUS_HOLD_NOT_ALLOWED` | A hold time for an action that cannot be held. |
| `TRIGGER_GAME_ACTION_STATUS_FILTERED` | The game filtered the action. |

Test of 2026-11-21: `emote_wave` without a hold time gave `OK` with an empty message, and the character waved in the game. `Game.log` showed no line for the trigger.

`USER.cfg` did not contain `server.game.telemetry.trigger.actions.enabled`. Thus, in the test build, each local program can trigger each listed action as soon as the server is on, also `v_self_destruct`.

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
- It connects to `127.0.0.1` on the port of `USER.cfg` of the environment folder of the running game (decision 39 in [Decisions](./README.md#decisions)), else on the port 2942. The desktop companion has no setting for the port. The connector does not read the port from `Game.log` (see principle 14 in [Principles](./README.md#principles)).
- It is a pass-through (decision 47 in [Decisions](./README.md#decisions)). It contains no message definitions and no mapping, and it does not decode the messages. It reads each message of `TelemetryStream` with the framing of gRPC (5 bytes before each message), with a limit of the size of a message, and uploads the message without a change and without the 5 bytes. The relay decodes the messages with the mapping of the game version (see [Field mappings of the gRPC frames](./README.md#field-mappings-of-the-grpc-frames)).
- It removes no field, also not a field with high sensitivity (for example the wallet balance) or a field whose meaning is unknown. It uploads only while the owner turned on its switch in the local access layer (see [Local access layer](./README.md#local-access-layer)).
- It reduces the frames of the game (approximately 16 each second in LIVE 4.10.3, approximately 19 in the PTU 5.0) only by the frames that are byte-identical to the frame before them, and uploads the other frames in batches (see [The gRPC connector](./README.md#the-grpc-connector)). A batch obeys the limits of the gRPC connector in `catalog.json` of the [shared definitions](../../remote-control-program-definitions/README.md).
- It triggers only the game actions of the catalog (planned, [#2292](https://github.com/simonknittel/sam/issues/2292)). It maps the status of the game to the result of the Remote Control Program: `OK` is `applied`, each other status is `failed` with the status as the reason.
- It tries to connect 1 second after its start, and then in a cycle: after 1 minute, after 2 more minutes, then every 3 minutes. The end of a connection (for example when the game client quits) starts the cycle again.
- In the main menu, the stream repeats the last frame (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)). The connector leaves out these frames, thus it uploads nothing until the first frame that differs. The connection stays open, and the values of the states become stale.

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
| 2026-12-01 | LIVE 4.10.201.48085, build 13220821 | `TelemetryStream` for 9 minutes: a quantum jump in the pilot seat of an Origin 325a, approximately 2 minutes in the main menu, and the stop of the game (see [Main menu and stop of the game](#main-menu-and-stop-of-the-game)) | 9,048 frames. `3.2.8.2.7.2` was on for the 308.5 seconds of the jump. In the main menu, the same frame 15 times each second. At the stop, a reset of the connection (`UNAVAILABLE`, no gRPC status). |

The tests used Python with `grpcio` 1.71.0 and raw calls: the client sent and decoded the bytes of the protobuf wire format without generated code, because the server has no reflection. The tests of 2026-11-29 and 2026-12-01 used no definitions of other sources: the recorder of the repository of the desktop companion wrote each message, and a decoder of the wire format read them.
