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
  type StateCapabilityId,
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

export enum StateValueKind {
  /** The game sends no data for the field */
  Null = "null",
  /** A list or an object without entries */
  Empty = "empty",
  Scalar = "scalar",
}

export type StateValueCell =
  | { readonly kind: StateValueKind.Null | StateValueKind.Empty }
  | {
      readonly kind: StateValueKind.Scalar;
      /** The value as it is, for example `0.25`, `true` or `Levski` */
      readonly text: string;
      /** The meaning of a raw value of the game, for example `SCM` */
      readonly meaning: string | null;
    };

/** One field of the value of a state */
export interface StateValueRow {
  /** The JSON path, for example `vehicle.quantum_travel.state` or `locations[0].id` */
  readonly path: string;
  readonly value: StateValueCell;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const formatScalar = (value: unknown) => {
  if (typeof value === "string") return value === "" ? '""' : value;
  return String(value);
};

/**
 * The fields of the value of a state as rows, in the order of the value. It
 * walks the value and knows no field: a new field of the game shows without
 * a change here. Only the meanings of the raw values are a map.
 */
export const getStateValueRows = (
  capabilityId: StateCapabilityId,
  value: unknown,
): StateValueRow[] => {
  const meanings = ENUM_MEANINGS[capabilityId];
  const rows: StateValueRow[] = [];

  const walk = (path: string, part: unknown) => {
    if (part === null || part === undefined) {
      rows.push({ path, value: { kind: StateValueKind.Null } });
      return;
    }

    if (Array.isArray(part)) {
      if (part.length <= 0)
        rows.push({ path, value: { kind: StateValueKind.Empty } });
      part.forEach((item, index) => walk(`${path}[${index}]`, item));
      return;
    }

    if (isRecord(part)) {
      const entries = Object.entries(part);
      if (entries.length <= 0)
        rows.push({ path, value: { kind: StateValueKind.Empty } });
      for (const [key, item] of entries)
        walk(path === "" ? key : `${path}.${key}`, item);
      return;
    }

    rows.push({
      path,
      value: {
        kind: StateValueKind.Scalar,
        text: formatScalar(part),
        meaning:
          typeof part === "number" ? (meanings[path]?.[part] ?? null) : null,
      },
    });
  };

  walk("", value);
  return rows;
};
