# Shared test data of the Remote Control Program

The implementations of the log file connector (TypeScript and Rust), the gRPC connector (Rust), the mappings of the gRPC frames (TypeScript), the protocol and the relay use this data. The repository of the desktop companion gets a copy (decision 32 of the concept). They must give the same results (principle 11 and decision 22 of the [concept](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/README.md)). The format is neutral: plain log files and JSON with snake_case keys.

The expected values are immutable data, like the patterns of the Log Analyzer. Do not change an expected value to make a test pass. A different result needs a new version of the rule (see `pnpm-monorepo/packages/domain/src/remoteControlProgram/ipAddressMarker.ts`). You can add files and cases. Check a new expected value with a second implementation or by hand.

Exception: a new version of the gRPC connector or of a capability, and a new minimum version of the protocol, replace the cases of the protocol messages (`protocol-messages/`, `binary-messages/`), because the relay does not accept the older versions. A new version of a capability also replaces the expected values of the gRPC frame cases (`grpc-frames/`): it needs a new version of the mapping of the frames. `mapping_version` and `capability_versions` of each file of `grpc-frames/` name the versions of the expected values. A retired mapping keeps its file: no mapping applies to its game version anymore. A retired type of the Log Analyzer removes its matches from `log-files/expected-matches.json`, because the log file connectors skip its pattern.

Tests that use this data:

- `pnpm-monorepo/packages/domain/src/remoteControlProgram/fixtures.test.ts`
- `pnpm-monorepo/packages/domain/src/logAnalyzer/logAnalyzerEntries.test.ts`
- `pnpm-monorepo/packages/remote-control-program-runtime/src/logFile/logFileReader.fixtures.test.ts`
- `pnpm-monorepo/packages/remote-control-program-runtime/src/browserRuntime/logFolderReader.test.ts`
- The tests of the log file reader and of the Log Analyzer that use the sample lines (`logEntrySamples.ts` in `pnpm-monorepo/packages/remote-control-program-runtime/src/testing/` and in `pnpm-monorepo/apps/app/src/modules/log-analyzer/utils/`)

## `grpc-frames/`

Frames of `TelemetryStream` of the gRPC interface of the game client (see [The gRPC interface of the game client](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/grpc-interface.md)), in two files:

- `cases.json`: frames recorded on LIVE 4.10.3 (build 13220821) on 2026-11-29, with the values of mapping version 1. Mapping version 1 is retired (it derived `player_status` version 1, which the relay no longer accepts), so SAM derives no values from these frames: its test only checks that no mapping applies to `game_version`. The expected values stay as they are for the desktop companion, which uses the frames of this file.
- `cases-5.0.json`: synthetic frames of the PTU 5.0, with the values of mapping version 4. The structure of each frame is the structure of the recordings of 2026-12-18 (build 13459838). The official `.proto` files of the game (`remote-control-program-definitions/game-telemetry-proto/`) give the meaning of each field. The values are made up: the handle `TestPilot`, the balance 123456, the entity ids, the contract, the shard and the times. A script encoded them, so the frames are not byte for byte the frames of the game. The frames of the cases for situations that the recordings do not have (for example a life event, a contract in its revision 2, a vehicle without shields, or a frame before the game knows the balance and the location) are changed frames of other cases.

Each file has:

- `game_version`: the game version of the frames (`Version` of `build_manifest.id`).
- `mapping_version`: the version of the mapping of the frames that gives the expected values (see `grpcFrameMappings.ts` in `pnpm-monorepo/packages/domain/src/remoteControlProgram/`). The relay selects it with the game version.
- `capability_versions`: the version of each capability of the expected values.
- `cases`

Each case has:

- `description`: the situation in the game.
- `frame`: one protobuf message of the stream in Base64, without the 5 bytes of the gRPC framing.
- `expected`: the values of the states that the mapping derives from the frame, in this order: `player_status`, `wallet_balance`, `location` and `game_session` (`cases.json`: only `player_status` and `wallet_balance`). A state without a value is not in `expected`. A number is the exact value of the 32-bit float of the frame as a 64-bit float (a 64-bit float of the frame, such as the distance of the quantum travel, stays as it is). A name is the text of the frame without a change, also with the entity id of the game (for example `AEGS_Tiburon_SeatDashboard_Pilot_942389233278`).
- `tracked_contract_in_frame` (only `cases-5.0.json`): what the frame tells about the tracked contract. `none`: no contract is tracked (no contract or the revision 0). `details`: the frame has the details of the contract, in `tracked_contract` of `player_status`. `without_details`: a contract is tracked, but the frame has no details (the game sends them once for each revision of the contract). The relay then gives the last details of the same runtime (see `TrackedContractInFrame` in `grpcFrameMapping.ts`).
- `life_event_in_frame` (only `cases-5.0.json`): the type of the last life event of the frame (`GameEventType` of `gameTelemetryDefinitions.ts`: spawn, death, respawn or downed), or null. The relay keeps it in `last_life_event` of `player_status`. Thus `last_life_event` of `expected` is always null.

The test of SAM selects the mapping with `game_version`, derives the values of each frame, and compares them with the expected values. It also checks that the capability versions are the current versions of the catalog.

The desktop companion uses only `description` and `frame` of the cases. It finds these cases of `cases-5.0.json` by their description. Do not change the description or the frame of these cases:

- "Seated as the pilot of a powered RSI Apollo Medivac, landed in a hangar of Levski in SCM, guns mode, with the debug info"
- "Flight in the armistice zone of the People's Alliance in NAV mode with the doors open"
- "On foot in Levski without the debug info, in the one frame with the details of the contract that the player tracked"

## `grpc-frame-blocks/`

Compressed frames of the gRPC connector, as the messages `grpc_frame_block` and `grpc_live_frames` have them. The format is in `pnpm-monorepo/packages/domain/src/remoteControlProgram/grpcFrameBlock.ts`. A Python script and the `zstd` program made them. Each case has:

- `description`
- `frames`: the time after the start of the block (`offset_milliseconds`) and the message in Base64 (`bytes`) of each frame.
- `packed`: the frames before the compression, in Base64. Each implementation gives exactly these bytes.
- `block`: the zstd compression of `packed`, in Base64. Each implementation can decompress it. The bytes of a compression depend on the implementation, thus do not compare them.

## `binary-messages/`

`cases.json` contains `cases`: binary messages of the [protocol](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/README.md#protocol) from a runtime to the relay service. The format is in `pnpm-monorepo/packages/domain/src/remoteControlProgram/binaryUpMessages.ts`. A Python script made them. Each case has:

- `description`
- `valid`: the result of the parser.
- `message`: the full message in Base64.
- `header`: the header, or null for a message that is not valid. The order of the keys and the white space of a header are free, thus do not compare the bytes of a header.
- `frames`: the compressed frames of the message in Base64 (a block of `grpc-frame-blocks/`), or null for a message that is not valid.

## `ip-address-marker/`

A program reads the IP rule from `ip-address-rule.json` of the [export of the shared definitions](https://github.com/simonknittel/sam/blob/main/remote-control-program-definitions/README.md):

- `marker`: the text that replaces each address.
- `patterns`: the regular expressions (`name`, `source`) in the order of their application. Apply each expression `passes_per_pattern` times. Each time, replace all matches (`g` in JavaScript, `replace_all` in Rust). Use no other flag: no case-insensitive flag, no multiline flag.
- `replacement`: the replacement text in the syntax of the `regex` crate of Rust (`rust`). The replacement puts the groups 1 and 2 around the marker. In JavaScript, the replacement is `$1IP_REDACTED$2`.

`cases.json` contains `cases`. Each case has:

- `description`
- `input`: a raw line.
- `output`: the raw line after the rule.
- `input_contains_ip_address`, `output_contains_ip_address`: the result of the check of the relay. The check is true when one of the expressions finds a match.

## `log-file-header/`

`cases.json` contains `cases`: the first lines of log files with the values of their header (see the header rule in the [export of the shared definitions](https://github.com/simonknittel/sam/blob/main/remote-control-program-definitions/README.md)). Each case has:

- `description`
- `lines`: the lines of the start of a complete file, each without its `\n`. A line of a file with CRLF line ends has a `\r` at its end.
- `game_environment`, `game_build`: the values of the header, or null.

## `protocol-messages/`

`cases.json` contains `cases`: messages of the [protocol](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/README.md#protocol) between a runtime and the relay service. Each case has:

- `description`
- `direction`: `up` (from the runtime to the relay service) or `down` (from the relay service to the runtime).
- `valid`: the result of the schema of the protocol. An unknown field gives no error: the schemas remove it. An unknown message type or an unknown value of an enum is not valid.
- `message`: the full message with its envelope.

## `connection-token-answers/`

`cases.json` contains `cases`: answers with the status 200 of the route of the connection tokens (`POST /api/remote-control-program/connection-token`, see [Connection and tokens](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/README.md#connection-and-tokens)). Each case has `description` and `answer`. Each answer has these fields and no other field:

- `token`: the connection token for the `hello` and the `token_renewal`. The runtime sends it without a change. The tokens of the cases have no valid signature.
- `relay_url`: the WebSocket URL of the relay service (`ws` or `wss`, at most 2,048 characters), or null when the app has no relay service.
- `citizen_id`: the citizen of the user, the owner of the runtime (1 to 100 characters).

A reader ignores an unknown field. The test of SAM makes sure that the schema of the answer of the route accepts each case and knows each field of it.

## `log-entry-hash/`

`cases.json` contains `cases`. Each case has `description`, `type`, `oldest_type` (the oldest type of the pattern chain, see `supersedes` of the patterns), `raw_line_with_marker` and `hash`. The hash is SHA-256 (hexadecimal, lowercase) of the UTF-8 text: `oldest_type`, a line feed (`\n`) and `raw_line_with_marker`.

## `log-entry-samples/`

`cases.json` contains `cases`: one sample line for each type of the Log Analyzer, also for each older version of a type and for each retired type. The lines are real lines of the game with the handles, the ids and the addresses replaced. Each case has:

- `type`: the type (see `LogAnalyzerEntryType` in `pnpm-monorepo/packages/domain/src/logAnalyzer/logAnalyzerEntries.ts`).
- `line`: the text that the pattern of the type matches. A match of two lines contains `\r\n` between the two lines.

Each implementation of the patterns (see `log-entry-patterns.json` of the [export of the shared definitions](https://github.com/simonknittel/sam/blob/main/remote-control-program-definitions/README.md)) checks for each case:

- The pattern of the type matches the whole `line`, from its first character.
- The first line of `line` holds the marker of the pattern.
- Each newer version of the type (see `supersedes`) also matches the whole `line`.
- In a file with the lines of all cases, joined with `\r\n`, the pattern finds only its own `line`. The file leaves out the lines of the other versions of the type, because they can match the same lines.

A retired type has a case, but no pattern in the export: skip it.

## `log-folder-layouts/`

`cases.json` contains `cases`: folders of the game and of the launcher, and the log files that the log file connector reads in them. Each case has:

- `description`
- `files`: the paths of the files, relative to the root of the case, with `/` between the folders. The folders of the paths exist. The content of the files is not important: make empty files.
- `selections`: the folders that the owner can select.

Each selection has:

- `selected_folder`: the path of the folder, relative to the root of the case.
- `environment_folders`: the paths of the environment folders that the desktop companion finds, sorted by their path. An empty list: the folder has no environment folder.
- `log_files`: the paths of the log files that the desktop companion reads. The order is free.
- `browser_runtime` (optional): `environment_folders` and `log_files` of the browser runtime, when they are different. A browser cannot read the parent folders of the selected folder. Thus the browser runtime reads only the selected folder when it is an environment folder, and a folder in an environment folder (for example `logbackups`) gives no environment folder.

## `log-files/`

Log files of the game in the folders of the game. The handles are invented. The IP addresses are from the ranges for documentation (RFC 5737 and RFC 3849).

| File                                                            | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LIVE/Game.log`                                                 | The running session. CRLF line ends. The game still writes the last line: it has no line end.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `LIVE/logbackups/Game Build(10498765) 21 Nov 26 (17 58 43).log` | A session that crashed. CRLF line ends. At the end, the crash report without timestamps.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `LIVE/logbackups/Game Build(10512345) 22 Nov 26 (20 14 05).log` | A session that ended. LF line ends. IPv6 addresses, also after a key (`ipv6:`, `peer_addr:`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `LIVE/logbackups/Game Build(10523456) 23 Nov 26 (19 02 11).log` | The encoding and the character classes. LF line ends. Bytes that are not valid UTF-8: each invalid byte or incomplete sequence becomes one replacement character (U+FFFD), like the `TextDecoder` of a browser. A valid character outside of ASCII. Two lines that give no match, because `\w` and `\d` of JavaScript match only ASCII characters: a shard name with `ü`, and a timestamp with an Arabic-Indic digit. A Rust engine with Unicode classes would match them.                                                                                                                                                                                                                               |
| `LIVE/logbackups/Game Build(13220821) 24 Nov 26 (18 05 12).log` | The lines about aUEC: the notifications of a transaction and of the refuelling, the request to a refinery, and the requests and failures of the insurance claims. Lines that give no match: lines with the same tags or texts, the completions of the insurance claims (`Claim Complete`), which have no pattern, and the lines of retired types (see the [export of the shared definitions](https://github.com/simonknittel/sam/blob/main/remote-control-program-definitions/README.md)): the answers of the shops (with and without a shop name) and the notification of a refinery. A short header: the build number in line 1 (`BackupNameAttachment`) and the executable in line 3. CRLF line ends. |
| `PTU/Game.log`                                                  | A session of the environment PTU with the full header: the build number in line 1 (`BackupNameAttachment`) and the executable in line 5. CRLF line ends.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

`expected-matches.json` contains `files`. Each file has:

- `path`: relative to `log-files/`.
- `session_start_from_file_name`: the local time in the name of a backup (without a time zone), or null.
- `game_environment`, `game_build`: the values of the header of the file (see `log-file-header/`), or null. Each match of the file has these values.
- `matches`: the matches of the log file connector (`createLogFileReader` of the browser runtime, a full read of the file), sorted by `line_number` and `type`.

Each match has:

- `line_number`: the number of the first line of the match. The first line of the file has the number 1.
- `type`: the newest version of the pattern that matches the line.
- `iso_date`: the time of the entry. For a type that takes the time of the preceding line (the crash), the time of the last line with a timestamp before the match.
- `raw_line`: the text of the match. A match of two lines contains the line end of the file (`\r\n` or `\n`) between the two lines. It has no line end and no `\r` at its end.
- `raw_line_with_marker`: `raw_line` after the IP rule.
- `hash`: the hash of the entry (see `log-entry-hash/`).

A last line without a line end gives no match in a file that the game still writes (`Game.log`), also when the pattern of the type accepts the part that the game wrote. The connector waits for the line end. Else the part and the full line would give two entries with different hashes. A backup (a file with the start of its session in its name, in `logbackups/`) is finished: its last line gives a match also without a line end.
