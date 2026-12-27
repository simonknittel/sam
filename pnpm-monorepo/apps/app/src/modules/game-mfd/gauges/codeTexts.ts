import {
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
} from "@sam-monorepo/domain";

/** By the raw value of the game. A value without a word is unknown. */
export type CodeTexts = ReadonlyMap<number, string>;

const UNSPECIFIED = 0;

/**
 * The words of the official SDK: the name of the value in capitals, for
 * example "ON FOOT" for `GameLocomotion.OnFoot`
 */
const createCodeTexts = (
  gameEnum: Readonly<Record<string, string | number>>,
  otherWords: readonly (readonly [number, string])[] = [],
): CodeTexts =>
  new Map([
    ...Object.entries(gameEnum).flatMap(([name, code]) =>
      typeof code === "number" && code !== UNSPECIFIED
        ? [
            [
              code,
              name.replaceAll(/([a-z])([A-Z])/g, "$1 $2").toUpperCase(),
            ] as const,
          ]
        : [],
    ),
    ...otherWords,
  ]);

export const INTOXICATION_TEXTS: CodeTexts = new Map([
  [0, "SOBER"],
  [1, "MILD"],
  [2, "INTOX"],
  [3, "OVERDOSE"],
]);

export const LOCOMOTION_TEXTS = createCodeTexts(GameLocomotion);
export const CREW_ROLE_TEXTS = createCodeTexts(GameCrewRole);
export const OPERATOR_MODE_TEXTS = createCodeTexts(GameOperatorMode);
export const VEHICLE_TYPE_TEXTS = createCodeTexts(GameVehicleType);
export const DEPLOYMENT_TEXTS = createCodeTexts(GameDeploymentState);
export const DOOR_OPEN_TEXTS = createCodeTexts(GameDoorOpenState);
export const DOOR_LOCK_TEXTS = createCodeTexts(GameDoorLockState);
export const QUANTUM_STATE_TEXTS = createCodeTexts(GameQuantumTravelState);

export const MASTER_MODE_TEXTS = createCodeTexts(GameMasterMode, [
  // The game sends the master mode SMP without a value
  [GameMasterMode.Unspecified, "SMP"],
  [GameMasterMode.Navigation, "NAV"],
]);

export const SESSION_STATE_TEXTS = createCodeTexts(GameSessionState, [
  [GameSessionState.FrontEnd, "MAIN MENU"],
]);

export const LIFE_EVENT_TEXTS: CodeTexts = new Map([
  [GameEventType.ActorSpawn, "SPAWN"],
  [GameEventType.ActorDead, "DEAD"],
  [GameEventType.ActorRespawn, "RESPAWN"],
  [GameEventType.ActorDowned, "DOWNED"],
]);
