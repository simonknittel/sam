import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";
import {
  GameAnnunciatorState,
  GameCountermeasureType,
  GameCrewRole,
  GameDeploymentState,
  GameDoorLockState,
  GameDoorOpenState,
  GameEventType,
  GameLocomotion,
  GameMasterMode,
  GameOperatorMode,
  GameQuantumTravelState,
  GameSessionState,
  GameVehicleType,
} from "./gameTelemetryEnums.js";
import {
  ActorCrewRole,
  ActorLocomotionState,
  ActorOperatorMode,
  Countermeasures_CountermeasureType,
  GameEvent_GameEventType,
  GameState,
  QuantumTravelState,
  VehicleAnnunciator_AnnunciatorState,
  VehicleComponentDeploymentState,
  VehicleDoorState_DoorLockState,
  VehicleDoorState_DoorOpenState,
  VehicleMasterMode,
  VehicleType,
} from "./gameTelemetryProto/sc/game/telemetry/v1/types_pb.js";

const PACKAGE_FOLDER = join(import.meta.dirname, "..", "..");
const GENERATED_FOLDER = join(
  "src",
  "remoteControlProgram",
  "gameTelemetryProto",
);
const BIN_FOLDER = join(PACKAGE_FOLDER, "node_modules", ".bin");

const listGeneratedFiles = async (folder: string) =>
  (await readdir(folder, { recursive: true }))
    .filter((file) => file.endsWith(".ts"))
    .toSorted();

test(
  "the generated code is the code of the current .proto files",
  { timeout: 60_000 },
  async () => {
    const outputFolder = await mkdtemp(join(tmpdir(), "game-telemetry-proto-"));
    try {
      await promisify(execFile)(
        join(BIN_FOLDER, "buf"),
        ["generate", "--output", outputFolder],
        {
          cwd: PACKAGE_FOLDER,
          env: {
            ...process.env,
            PATH: `${BIN_FOLDER}${delimiter}${process.env.PATH}`,
          },
        },
      );

      const expectedFolder = join(outputFolder, GENERATED_FOLDER);
      const actualFolder = join(PACKAGE_FOLDER, GENERATED_FOLDER);
      const files = await listGeneratedFiles(expectedFolder);
      expect(await listGeneratedFiles(actualFolder)).toEqual(files);
      for (const file of files)
        expect(
          await readFile(join(actualFolder, file), "utf8"),
          `${file} is not current: run "pnpm run generate" in packages/domain`,
        ).toBe(await readFile(join(expectedFolder, file), "utf8"));
    } finally {
      await rm(outputFolder, { recursive: true, force: true });
    }
  },
);

const toPascalCase = (screamingSnakeCase: string) =>
  screamingSnakeCase
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join("");

/** The names and the numbers of a TypeScript enum with numbers */
const listEnumValues = (
  enumValues: Readonly<Record<string, string | number>>,
) =>
  Object.entries(enumValues).filter(([, value]) => typeof value === "number");

test.each([
  [GameDeploymentState, VehicleComponentDeploymentState],
  [GameDoorOpenState, VehicleDoorState_DoorOpenState],
  [GameDoorLockState, VehicleDoorState_DoorLockState],
  [GameVehicleType, VehicleType],
  [GameMasterMode, VehicleMasterMode],
  [GameAnnunciatorState, VehicleAnnunciator_AnnunciatorState],
  [GameCountermeasureType, Countermeasures_CountermeasureType],
  [GameEventType, GameEvent_GameEventType],
  [GameLocomotion, ActorLocomotionState],
  [GameCrewRole, ActorCrewRole],
  [GameOperatorMode, ActorOperatorMode],
  [GameQuantumTravelState, QuantumTravelState],
  [GameSessionState, GameState],
])(
  "the enum of SAM has the values of the official enum %#",
  (samEnum, officialEnum) => {
    expect(listEnumValues(samEnum)).toEqual(
      listEnumValues(officialEnum).map(([name, value]) => [
        toPascalCase(name),
        value,
      ]),
    );
  },
);
