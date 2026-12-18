import {
  CapabilityId,
  GameDoors,
  GameLandingGear,
  GameLocomotion,
  GameMasterMode,
  GameOperatorMode,
  GameQuantumTravelState,
  GameSessionState,
  type StateCapabilityId,
} from "@sam-monorepo/domain";

type EnumMeanings = Readonly<Record<number, string>>;

/**
 * The meanings of the raw values of the game that the recordings show (see
 * `stateValues.ts`). Only these fields have a map: all other values show as
 * they are. The game can send other values, which show without a meaning.
 */
const ENUM_MEANINGS: Readonly<
  Record<StateCapabilityId, Readonly<Record<string, EnumMeanings>>>
> = {
  [CapabilityId.PlayerStatus]: {
    "vitals.locomotion": {
      [GameLocomotion.OnFoot]: "Zu Fuß",
      [GameLocomotion.Eva]: "EVA",
      [GameLocomotion.Seated]: "Sitzt",
    },
    "vitals.operator_mode": {
      [GameOperatorMode.Guns]: "Guns",
      [GameOperatorMode.Missiles]: "Missiles",
      [GameOperatorMode.Scanning]: "Scanning",
      [GameOperatorMode.Quantum]: "Quantum",
    },
    "vehicle.landing_gear": {
      [GameLandingGear.Up]: "Eingefahren",
      [GameLandingGear.Down]: "Ausgefahren",
      [GameLandingGear.Moving]: "In Bewegung",
    },
    "vehicle.doors": {
      [GameDoors.Open]: "Offen",
      [GameDoors.Closed]: "Geschlossen",
    },
    "vehicle.master_mode": {
      [GameMasterMode.Nav]: "NAV",
      [GameMasterMode.Scm]: "SCM",
    },
    "vehicle.quantum_travel.state": {
      [GameQuantumTravelState.Off]: "Aus",
      [GameQuantumTravelState.Idle]: "Bereit",
      [GameQuantumTravelState.Aligning]: "Ausrichten",
      [GameQuantumTravelState.Traveling]: "Im Sprung",
      [GameQuantumTravelState.Cooldown]: "Abkühlen",
    },
  },
  [CapabilityId.WalletBalance]: {},
  [CapabilityId.Location]: {},
  [CapabilityId.GameSession]: {
    state: {
      [GameSessionState.MainMenu]: "Hauptmenü",
      [GameSessionState.Loading]: "Lädt",
      [GameSessionState.Universe]: "Im Universum",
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
