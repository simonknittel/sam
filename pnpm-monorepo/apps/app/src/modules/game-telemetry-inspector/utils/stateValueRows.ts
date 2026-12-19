import {
  CapabilityId,
  GameAnnunciatorState,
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
  listStateFieldEntries,
  listStateFieldPathsBelow,
  StateFieldContentKind,
  type StateCapabilityId,
  type StateFieldScalar,
} from "@sam-monorepo/domain";

type EnumMeanings = Readonly<Record<number, string>>;

const DEPLOYMENT_MEANINGS: EnumMeanings = {
  [GameDeploymentState.Retracted]: "Eingefahren",
  [GameDeploymentState.Deploying]: "Fährt aus",
  [GameDeploymentState.Deployed]: "Ausgefahren",
  [GameDeploymentState.Retracting]: "Fährt ein",
};

const ANNUNCIATOR_MEANINGS: EnumMeanings = {
  [GameAnnunciatorState.Nominal]: "OK",
  [GameAnnunciatorState.Off]: "Aus",
  [GameAnnunciatorState.MinorFlashing]: "Warnung, blinkt",
  [GameAnnunciatorState.MinorOn]: "Warnung",
  [GameAnnunciatorState.MajorFlashing]: "Alarm, blinkt",
  [GameAnnunciatorState.MajorOn]: "Alarm",
};

/**
 * The meanings of the raw values of the game: the official enums of the
 * definitions (`gameTelemetryDefinitions.ts` of the domain). Only these
 * fields have a map: all other values show as they are. The game can send
 * other values, which show without a meaning.
 */
const ENUM_MEANINGS: Readonly<
  Record<StateCapabilityId, Readonly<Record<string, EnumMeanings>>>
> = {
  [CapabilityId.PlayerStatus]: {
    "vitals.intoxication_level": {
      0: "Nüchtern",
      1: "Leicht berauscht",
      2: "Berauscht",
      3: "Überdosis",
    },
    "vitals.locomotion": {
      [GameLocomotion.OnFoot]: "Zu Fuß",
      [GameLocomotion.Eva]: "EVA",
      [GameLocomotion.Seated]: "Sitzt",
    },
    "vitals.crew_role": {
      [GameCrewRole.Pilot]: "Pilot",
      [GameCrewRole.Gunner]: "Gunner",
      [GameCrewRole.Crew]: "Crew",
    },
    "vitals.operator_mode": {
      [GameOperatorMode.Inactive]: "Inaktiv",
      [GameOperatorMode.Flight]: "Flight",
      [GameOperatorMode.Combat]: "Combat",
      [GameOperatorMode.Turret]: "Turret",
      [GameOperatorMode.Missile]: "Missile",
      [GameOperatorMode.Scanning]: "Scanning",
      [GameOperatorMode.Mining]: "Mining",
      [GameOperatorMode.QuantumNavigation]: "Quantum",
      [GameOperatorMode.Refuel]: "Refuel",
      [GameOperatorMode.Salvage]: "Salvage",
    },
    "vehicle.type": {
      [GameVehicleType.Spaceship]: "Raumschiff",
      [GameVehicleType.Ground]: "Bodenfahrzeug",
      [GameVehicleType.Gravlev]: "Gravlev",
      [GameVehicleType.Boat]: "Boot",
    },
    "vehicle.landing_gear": DEPLOYMENT_MEANINGS,
    "vehicle.vtol": DEPLOYMENT_MEANINGS,
    "vehicle.transformation": DEPLOYMENT_MEANINGS,
    "vehicle.doors.open_state": {
      [GameDoorOpenState.Opened]: "Offen",
      [GameDoorOpenState.Closed]: "Geschlossen",
    },
    "vehicle.doors.lock_state": {
      [GameDoorLockState.Unlocked]: "Entriegelt",
      [GameDoorLockState.Locked]: "Verriegelt",
    },
    "vehicle.annunciators.power": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.weapons": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.thrusters": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.shields": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.coolers": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.quantum_drive": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.radar": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.proximity": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.hit": ANNUNCIATOR_MEANINGS,
    "vehicle.annunciators.missile": ANNUNCIATOR_MEANINGS,
    "vehicle.master_mode.mode": {
      [GameMasterMode.Unspecified]: "SMP",
      [GameMasterMode.Navigation]: "NAV",
      [GameMasterMode.Scm]: "SCM",
      [GameMasterMode.Stealth]: "Stealth",
    },
    "vehicle.quantum_travel.state": {
      [GameQuantumTravelState.Off]: "Aus",
      [GameQuantumTravelState.Idle]: "Bereit",
      [GameQuantumTravelState.Aligning]: "Ausrichten",
      [GameQuantumTravelState.Traveling]: "Im Sprung",
      [GameQuantumTravelState.Cooldown]: "Abkühlen",
    },
    "last_life_event.type": {
      [GameEventType.ActorSpawn]: "Spawn",
      [GameEventType.ActorDead]: "Tot",
      [GameEventType.ActorRespawn]: "Respawn",
      [GameEventType.ActorDowned]: "Außer Gefecht",
    },
  },
  [CapabilityId.WalletBalance]: {},
  [CapabilityId.Location]: {},
  [CapabilityId.GameSession]: {
    state: {
      [GameSessionState.FrontEnd]: "Hauptmenü",
      [GameSessionState.Loading]: "Lädt",
      [GameSessionState.InGame]: "Im Universum",
    },
  },
};

/** A value of a field as text */
export interface StateValueText {
  /** The value as it is, for example `0.25`, `true` or `Levski` */
  readonly text: string;
  /** The meaning of a raw value of the game, for example `SCM` */
  readonly meaning: string | null;
}

export const formatStateFieldValue = (
  capabilityId: StateCapabilityId,
  path: string,
  value: StateFieldScalar,
): StateValueText => ({
  text: value === "" ? '""' : String(value),
  meaning:
    typeof value === "number"
      ? (ENUM_MEANINGS[capabilityId][path]?.[value] ?? null)
      : null,
});

export type StateValueCell =
  | {
      readonly kind: StateFieldContentKind.Null | StateFieldContentKind.Empty;
    }
  | (StateValueText & { readonly kind: StateFieldContentKind.Scalar });

/** One field of the value of a state */
export interface StateValueRow {
  /** The JSON path, for example `vehicle.quantum_travel.state` or `locations[0].id` */
  readonly path: string;
  readonly value: StateValueCell;
}

/**
 * The fields of the value of a state as rows, in the order of the value. A
 * new field of the game shows without a change here: only the meanings of
 * the raw values are a map. A part that the game does not give, for example
 * `vehicle` outside of a vehicle, gives all its fields without data, thus
 * their history stays reachable.
 */
export const getStateValueRows = (
  capabilityId: StateCapabilityId,
  value: unknown,
): StateValueRow[] =>
  listStateFieldEntries(value).flatMap(({ path, content }): StateValueRow[] => {
    if (content.kind === StateFieldContentKind.Scalar)
      return [
        {
          path,
          value: {
            kind: content.kind,
            ...formatStateFieldValue(capabilityId, path, content.value),
          },
        },
      ];

    const paths =
      content.kind === StateFieldContentKind.Null
        ? listStateFieldPathsBelow(capabilityId, path)
        : [];
    return (paths.length > 0 ? paths : [path]).map((fieldPath) => ({
      path: fieldPath,
      value: { kind: content.kind },
    }));
  });
