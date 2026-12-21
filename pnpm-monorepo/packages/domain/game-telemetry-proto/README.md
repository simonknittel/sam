# The official `.proto` files of the Game Telemetry

Copies of the official schema of the gRPC interface of Star Citizen ("Game Telemetry"), package `sc.game.telemetry.v1`. The test `gameTelemetryDefinitions.test.ts` in `pnpm-monorepo/packages/domain/src/remoteControlProgram/` reads them, and checks the definitions of SAM against them (see decision 68 of the [concept](https://github.com/simonknittel/sam/blob/main/docs/architecture/remote-control-program/README.md#decisions)).

SAM is unofficial and independent. It is neither endorsed nor supported by Roberts Space Industries or Cloud Imperium Games.

## Source

| Item                                     | Value                                                                                                                                                                         |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository                               | [`cig-oss/starcitizen-sdk`](https://github.com/cig-oss/starcitizen-sdk)                                                                                                       |
| Tag                                      | `sc-5.0.4` (commit `6142464dc436238ea2b69ba714de5605272742ea`)                                                                                                                |
| Game version                             | Star Citizen Alpha 5.0.0 (`SDK_VERSION.md` of the SDK)                                                                                                                        |
| `proto/sc/game/telemetry/v1/api.proto`   | `crates/sc-telemetry-proto/proto/sc/game/telemetry/v1/api.proto` of the SDK: Perforce change 13359035 of the game source, plus the comment fix of the pending change 13422319 |
| `proto/sc/game/telemetry/v1/types.proto` | `crates/sc-telemetry-proto/proto/sc/game/telemetry/v1/types.proto` of the SDK: Perforce change 13267051 of the game source                                                    |
| `LICENSE`                                | `LICENSE` of the SDK (the same text as `LICENSES/LicenseRef-StarCitizen-Developer-Terms.txt`)                                                                                 |
| `NOTICE`                                 | `NOTICE` of the SDK                                                                                                                                                           |

## Licence

Copyright Cloud Imperium Games. `SPDX-License-Identifier: LicenseRef-StarCitizen-Developer-Terms` (`REUSE.toml` of the SDK). The Star Citizen Developer Terms and Licence in [`LICENSE`](LICENSE) apply to the files of this folder, except this README. The licence of SAM (`LICENSE` in the root of the repository) does not apply to them.

## Changes

The `.proto` files, `LICENSE` and `NOTICE` are unchanged copies. Only the folders are different: the `.proto` files keep their path below `proto/` of the SDK. This README is an addition of SAM.

Do not change the copies. A new tag of the SDK replaces them: copy the files again, update the table above, and correct the definitions of SAM until the test passes.

## Descriptions

The Game Telemetry Inspector of SAM shows the comments of the fields. The same test writes them into `gameTelemetryDescriptions.ts`, next to the test. The licence above also applies to the texts of that file. After a change of the copies, write it again in `pnpm-monorepo/packages/domain`:

```sh
pnpm exec vitest run src/remoteControlProgram/gameTelemetryDefinitions.test.ts --update
```
