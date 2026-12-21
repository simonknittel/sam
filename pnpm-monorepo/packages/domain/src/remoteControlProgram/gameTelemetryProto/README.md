# Generated code of the Game Telemetry

`buf generate` writes the TypeScript files of this folder from the official `.proto` files in [`game-telemetry-proto/`](../../../game-telemetry-proto/README.md) (see `buf.gen.yaml` of the package). Do not change them. The test `gameTelemetryProto.test.ts` fails when they are not current. To write them again, run this command in `pnpm-monorepo/packages/domain`:

```sh
pnpm run generate
```

| File                        | Content                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sc/game/telemetry/v1/*.ts` | The schemas, the types and the enums of the messages. `protoc-gen-es` writes them.                                                                                                                            |
| `descriptions.ts`           | The comments of the fields of `TelemetryStreamResponse` by the official names of the fields. The Game Telemetry Inspector shows them. The plugin `scripts/protocGenGameTelemetryDescriptions.ts` writes them. |

## Licence

Copyright Cloud Imperium Games. `SPDX-License-Identifier: LicenseRef-StarCitizen-Developer-Terms`. The Star Citizen Developer Terms and Licence in [`game-telemetry-proto/LICENSE`](../../../game-telemetry-proto/LICENSE) and the notices in [`game-telemetry-proto/NOTICE`](../../../game-telemetry-proto/NOTICE) apply to the files of this folder, except this README. The licence of SAM (`LICENSE` in the root of the repository) does not apply to them.

Changes: the files are a compiled form of the `.proto` files. `protoc-gen-es` compiled the messages and the enums to TypeScript. `descriptions.ts` contains the comments of the fields without a change, arranged by the names of the fields. This README is an addition of SAM.
