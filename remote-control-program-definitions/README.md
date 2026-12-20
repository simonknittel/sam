# Shared definitions of the Remote Control Program

The export of the shared definitions for the desktop companion (decisions 5 and 32 of the [concept](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/README.md#decisions)). The TypeScript code of SAM is the source. Do not change the files of this folder by hand, except this README.

Exception: `game-telemetry-proto/` contains copies of the official `.proto` files of the Game Telemetry with their licence. They are not an export, and their source is the SDK of Cloud Imperium Games (see [its README](game-telemetry-proto/README.md)).

Tests make sure that the files are current: they fail when a file is different from a new export. To write the files, run `pnpm run export:shared-definitions` in `pnpm-monorepo` of SAM.

The repository of the desktop companion copies this folder and the [shared test data](https://github.com/simonknittel/sam/blob/main/remote-control-program-fixtures/README.md) from the latest release tag of SAM.

| File | Content | Source |
| - | - | - |
| `up-message.schema.json` | The JSON Schema of the text messages from a runtime to the relay service. See below for `announce`. | `upMessageSchema` of `protocol.ts` in `packages/domain/src/remoteControlProgram/` |
| `binary-up-message-header.schema.json` | The JSON Schema of the header of the binary messages from a runtime to the relay service. See below for the frames of the game. | `binaryUpMessageHeaderSchema` of `binaryUpMessages.ts` |
| `down-message.schema.json` | The JSON Schema of the messages from the relay service to a runtime | `downMessageSchema` of `protocol.ts` |
| `protocol.json` | The protocol versions that the relay service accepts, the limit of the header of a binary message, the close codes of the reasons, and which reasons make a runtime connect again | `protocol.ts` |
| `catalog.json` | The capabilities, the connectors with their versions, the limits of the frame blocks of the gRPC connector, the runtime kinds, the limits of the relay service, and the URL scheme of the desktop companion | `catalog.ts` |
| `log-entry-patterns.json` | The patterns of the log file: the type, the oldest type of the pattern chain, the marker, the source and the flags of the JavaScript expression, and `takes_time_of_preceding_line` | `logAnalyzerEntries.ts` in `packages/domain/src/logAnalyzer/` |
| `log-file-header.json` | The rule of the header of a log file (decision 17): the number of the header lines (`line_count`), and for each field of an entry (`game_environment`, `game_build`) the source and the flags of the JavaScript expression of its header line, and the check of its value (`value_source`, `maximum_value_length`). See below for how to apply the rule. Also the check of the game version (`game_version`: `value_source`, `maximum_value_length`), which the gRPC connector applies to `Version` of `build_manifest.id`. | `logFileHeader.ts` |
| `ip-address-rule.json` | The IP rule (decision 22): the marker, the expressions (`name`, `source`) in the order of their application, the passes of each expression, and the replacement in the syntax of the `regex` crate of Rust. The [shared test data](https://github.com/simonknittel/sam/blob/main/remote-control-program-fixtures/README.md#ip-address-marker) tells how to apply the rule. | `ipAddressMarker.ts` |
| `login.json` | The values of the login of the desktop companion (decision 35) and the path of the route of the connection tokens. The paths are relative to the SAM address. The program adds the port of its listener to `redirect_uri` (RFC 8252 section 7.3). | `desktopCompanionLogin.ts` |
| `labels.json` | The German labels of the sharing popover: the categories and the types of the log entries in the order of the lists. They are presentation, not immutable data. | `PATTERNS.tsx` of the Log Analyzer in the app |

`log-entry-patterns.json` and `labels.json` leave out the retired types (`RETIRED_LOG_ANALYZER_ENTRY_TYPES` in `logAnalyzerEntries.ts`), thus a program does not match or offer them, but `up-message.schema.json` keeps their values for the uploads of older releases.

The JavaScript expressions use the semantics of JavaScript: for example, `\d` and `\w` match only ASCII characters, and `.` does not match a line terminator (`\n`, `\r`, U+2028 and U+2029). A different engine must give the same matches for the shared test data (see `log-files/` of the shared test data).

The header rule gives each entry of a log file the values of the header of the same file:

1. The header is the first `line_count` lines of the file. A line ends with `\n`. Remove one `\r` at the end of a line, and a byte order mark at the start of the file. In a file that the game still writes, a last line without a line end is not a complete line yet.
2. For each field, the first header line in which the expression finds a match, and whose group `value` passes the check, gives the value. The check: not more than `maximum_value_length` characters, and a match of `value_source`.
3. A field without such a line is null.

A read in parts gives the same values when it keeps the values of the lines that it read before, and continues with the next header line. The [shared test data](https://github.com/simonknittel/sam/blob/main/remote-control-program-fixtures/README.md#log-file-header) contains examples.

In `announce`, `capability_rules` has the switches of the capabilities that a connector announces (`log_entries`). The gRPC connector announces no capabilities: its one switch is in `connector_rules`, and applies to all capabilities of the connector in `catalog.json`.

The gRPC connector sends the frames of `TelemetryStream` in two lanes (see [Data flow](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/data-flow.md)). From protocol 8, both lanes use binary messages. The format of a binary message is in [`binaryUpMessages.ts`](https://github.com/simonknittel/sam/blob/main/pnpm-monorepo/packages/domain/src/remoteControlProgram/binaryUpMessages.ts), and the format of its compressed frames is in [`grpcFrameBlock.ts`](https://github.com/simonknittel/sam/blob/main/pnpm-monorepo/packages/domain/src/remoteControlProgram/grpcFrameBlock.ts). The [shared test data](https://github.com/simonknittel/sam/blob/main/remote-control-program-fixtures/README.md#binary-messages) has examples of both.

- `grpc_frame_block`, the history lane: one block every `history_block_milliseconds`. The relay service answers with an `ack`, and the connector sends a block again until it gets the `ack`.
- `grpc_live_frames`, the live lane: only after a `live_lane` message with an interval, and up to a `live_lane` message without one or the end of the connection. The relay service does not answer, and the connector does not send a message again.

The limits are the keys of the gRPC connector in `catalog.json`:

- `history_block_milliseconds`: the length of a block of the history lane.
- `maximum_frames_per_live_message`: the maximum of frames in one message of the live lane.
- `minimum_upload_interval_milliseconds`: the minimum time between two blocks, for example of the blocks that waited for a connection.
- `maximum_frames_per_block`: the maximum of frames in one block.
- `maximum_block_bytes`: the maximum of bytes of the compressed frames of one message, in both lanes.
- `maximum_frame_bytes`: the maximum of bytes of one frame.
- `unchanged_interval_milliseconds`: the time between two blocks without frames, while the game sends only the same frame.
- `buffer_milliseconds`: the maximum age of a frame that waits for a connection.

`connector_version` is the version of the gRPC connector in `catalog.json`: the relay refuses a block with a different version. A frame has no 5 bytes of the gRPC framing. The game environment, the build number and the game version of a block are null when the connector does not know them or when they do not pass their check. A block without a game version is valid.

In protocol 7, `grpc_frame_block` is a text message with the block in Base64. Up to protocol 6, the connector sends the frames with `grpc_frames`: a maximum of `maximum_frames_per_batch` frames, each with the time when the connector received it (`observed_at`) and the message in Base64 (`bytes`).

All keys are in snake_case. The values of the enums are the values of the TypeScript enums.
