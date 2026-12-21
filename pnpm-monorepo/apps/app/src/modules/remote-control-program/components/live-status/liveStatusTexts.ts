import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import {
  GameCrewRole,
  GameLocomotion,
  GameMasterMode,
  GameSessionState,
} from "@sam-monorepo/domain";
import type { IconType } from "react-icons";
import {
  FaAtom,
  FaBullseye,
  FaBurst,
  FaChair,
  FaClock,
  FaCrosshairs,
  FaDroplet,
  FaFileSignature,
  FaGamepad,
  FaGasPump,
  FaGaugeHigh,
  FaHandcuffs,
  FaHandshake,
  FaHeart,
  FaHeartCrack,
  FaLocationDot,
  FaPersonWalking,
  FaPlaneArrival,
  FaRadiation,
  FaRocket,
  FaRoute,
  FaServer,
  FaShieldHalved,
  FaSliders,
  FaTemperatureHalf,
  FaUtensils,
  FaWaveSquare,
  FaWind,
  FaWrench,
} from "react-icons/fa6";
import {
  LifeState,
  LiveStatusSeverity,
  type StatusWithoutValue,
} from "../../utils/liveStatus";

/** Also for Arena Commander, thus not "Im Universum" */
const SESSION_STATE_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameSessionState.FrontEnd, "Hauptmenü"],
  [GameSessionState.Loading, "Lädt"],
  [GameSessionState.InGame, "Im Spiel"],
]);

/** "Online" without a shared session state, and for an unknown value of the game */
export const formatSessionState = (sessionState: number | null) =>
  (sessionState === null ? null : SESSION_STATE_TEXTS.get(sessionState)) ??
  "Online";

/**
 * The ship of the cell and of the popover: the icon of the org fleet in the
 * guide of the fleet
 */
export const LINEUP_SHIP_ICON: IconType = FaRocket;

/** The rows of the popover */
export enum LiveStatusField {
  Location = "location",
  /** Only in an armistice zone */
  ArmisticeZone = "armistice_zone",
  /** Only in the main menu and in a loading screen */
  SessionState = "session_state",
  Shard = "shard",
  ServerFramesPerSecond = "server_frames_per_second",
  /** Only with a tracked contract */
  Contract = "contract",
  Objective = "objective",
  /** Only for a downed or dead player */
  LifeState = "life_state",
  Health = "health",
  Oxygen = "oxygen",
  Hunger = "hunger",
  Thirst = "thirst",
  /** Only outside of the normal range, because it changes the color of the icon */
  BodyTemperature = "body_temperature",
  Locomotion = "locomotion",
  /** Only in a seat with a role */
  CrewRole = "crew_role",
  /** Only with radiation */
  Radiation = "radiation",
  /** Only with a CrimeStat */
  CrimeStat = "crime_stat",
  VehicleName = "vehicle_name",
  HydrogenFuel = "hydrogen_fuel",
  /** Only with a quantum drive */
  QuantumFuel = "quantum_fuel",
  Decoys = "decoys",
  Noise = "noise",
  WeaponPower = "weapon_power",
  ShieldPower = "shield_power",
  HullHealth = "hull_health",
  MasterMode = "master_mode",
  /** Only with a destination: the drive aligns or travels */
  QuantumTravel = "quantum_travel",
  TimeToArrival = "time_to_arrival",
  /** Only for a landed ship */
  Landed = "landed",
}

interface LiveStatusFieldLabel {
  readonly label: string;
  /** Decorative: the label tells the field */
  readonly icon: IconType;
}

export const LIVE_STATUS_FIELD_LABELS: Readonly<
  Record<LiveStatusField, LiveStatusFieldLabel>
> = {
  [LiveStatusField.Location]: { label: "Standort", icon: FaLocationDot },
  [LiveStatusField.ArmisticeZone]: {
    label: "Armistice Zone",
    icon: FaHandshake,
  },
  [LiveStatusField.SessionState]: { label: "Spiel", icon: FaGamepad },
  [LiveStatusField.Shard]: { label: "Shard", icon: FaServer },
  [LiveStatusField.ServerFramesPerSecond]: {
    label: "Server-FPS",
    icon: FaGaugeHigh,
  },
  [LiveStatusField.Contract]: { label: "Contract", icon: FaFileSignature },
  [LiveStatusField.Objective]: { label: "Ziel", icon: FaBullseye },
  [LiveStatusField.LifeState]: { label: "Zustand", icon: FaHeartCrack },
  [LiveStatusField.Health]: { label: "Gesundheit", icon: FaHeart },
  [LiveStatusField.Oxygen]: { label: "Sauerstoff", icon: FaWind },
  [LiveStatusField.Hunger]: { label: "Hunger", icon: FaUtensils },
  [LiveStatusField.Thirst]: { label: "Durst", icon: FaDroplet },
  [LiveStatusField.BodyTemperature]: {
    label: "Körpertemperatur",
    icon: FaTemperatureHalf,
  },
  [LiveStatusField.Locomotion]: {
    label: "Fortbewegung",
    icon: FaPersonWalking,
  },
  [LiveStatusField.CrewRole]: { label: "Rolle", icon: FaChair },
  [LiveStatusField.Radiation]: { label: "Strahlung", icon: FaRadiation },
  [LiveStatusField.CrimeStat]: { label: "CrimeStat", icon: FaHandcuffs },
  [LiveStatusField.VehicleName]: { label: "Modell", icon: LINEUP_SHIP_ICON },
  [LiveStatusField.HydrogenFuel]: { label: "Hydrogen", icon: FaGasPump },
  [LiveStatusField.QuantumFuel]: { label: "Quantum Fuel", icon: FaAtom },
  [LiveStatusField.Decoys]: { label: "Decoys", icon: FaBurst },
  [LiveStatusField.Noise]: { label: "Noise", icon: FaWaveSquare },
  [LiveStatusField.WeaponPower]: { label: "Waffen", icon: FaCrosshairs },
  [LiveStatusField.ShieldPower]: { label: "Schilde", icon: FaShieldHalved },
  [LiveStatusField.HullHealth]: { label: "Hull", icon: FaWrench },
  [LiveStatusField.MasterMode]: { label: "Mode", icon: FaSliders },
  [LiveStatusField.QuantumTravel]: { label: "Quantum Travel", icon: FaRoute },
  [LiveStatusField.TimeToArrival]: { label: "Ankunft", icon: FaClock },
  [LiveStatusField.Landed]: { label: "Gelandet", icon: FaPlaneArrival },
};

/** The text of the lineup when the viewer has no grant and when the owner has no value */
const NO_DATA_TEXT = "Keine Live-Daten";

/**
 * The popover shows them in place of the values. The lineup status does not
 * tell a missing grant from a missing value (decision of the owner): both
 * show the same text.
 */
export const STATUS_WITHOUT_VALUE_TEXTS: Readonly<
  Record<StatusWithoutValue, string>
> = {
  [CurrentStateStatus.Loading]: "Wird geladen …",
  [CurrentStateStatus.Unavailable]: "Nicht verfügbar",
  [CurrentStateStatus.NotShared]: NO_DATA_TEXT,
  [CurrentStateStatus.NoValue]: NO_DATA_TEXT,
};

/**
 * The texts for screen readers of the person icon of a living player. A
 * downed or dead player has the text of the life state.
 */
export const PERSON_SEVERITY_TEXTS: Readonly<
  Record<LiveStatusSeverity, string>
> = {
  [LiveStatusSeverity.None]: "Vitalwerte in Ordnung",
  [LiveStatusSeverity.Low]: "Vitalwerte auffällig",
  [LiveStatusSeverity.Medium]: "Vitalwerte kritisch",
  [LiveStatusSeverity.High]: "Vitalwerte sehr kritisch",
};

/** The icon of a downed or dead player and its row in the popover */
export const LIFE_STATE_TEXTS: Readonly<
  Record<Exclude<LifeState, LifeState.Alive>, string>
> = {
  [LifeState.Downed]: "Außer Gefecht",
  [LifeState.Dead]: "Tot",
};

/** The texts for screen readers of a colored value of the popover */
export const VALUE_SEVERITY_TEXTS: Readonly<
  Record<LiveStatusSeverity, string>
> = {
  [LiveStatusSeverity.None]: "in Ordnung",
  [LiveStatusSeverity.Low]: "auffällig",
  [LiveStatusSeverity.Medium]: "kritisch",
  [LiveStatusSeverity.High]: "sehr kritisch",
};

export const STALE_PERSON_TEXT = "Vitalwerte veraltet";

/**
 * The group "Schiff" of the popover without a grant, without a value, or
 * with a value without a vehicle: the player sits in no seat of a powered
 * vehicle
 */
export const NO_VEHICLE_TEXT = `${NO_DATA_TEXT}, oder in keinem Sitz`;

export const STALE_SHIP_TEXT = "Schiff veraltet";

/**
 * The texts for screen readers of the color of the ship icon: the hull, the
 * shields and the countermeasures
 */
export const SHIP_SEVERITY_TEXTS: Readonly<Record<LiveStatusSeverity, string>> =
  {
    [LiveStatusSeverity.None]: "Schiff in Ordnung",
    [LiveStatusSeverity.Low]: "Schiff auffällig",
    [LiveStatusSeverity.Medium]: "Schiff kritisch",
    [LiveStatusSeverity.High]: "Schiff sehr kritisch",
  };

/**
 * The texts of the official display of the game. Each other value shows as a
 * number.
 */
const MASTER_MODE_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameMasterMode.Unspecified, "SMP"],
  [GameMasterMode.Navigation, "NAV"],
  [GameMasterMode.Scm, "SCM"],
  [GameMasterMode.Stealth, "Stealth"],
]);

export const formatMasterMode = (masterMode: number) =>
  MASTER_MODE_TEXTS.get(masterMode) ?? `Unbekannt (${masterMode})`;

/** The schema accepts each value, thus an other value shows as a number. */
const LOCOMOTION_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameLocomotion.OnFoot, "Zu Fuß"],
  [GameLocomotion.Eva, "EVA"],
  [GameLocomotion.Seated, "Sitzt"],
]);

/** Null for an unknown value of the game */
export const findLocomotionText = (locomotion: number) =>
  LOCOMOTION_TEXTS.get(locomotion) ?? null;

export const formatLocomotion = (locomotion: number) =>
  findLocomotionText(locomotion) ?? `Unbekannt (${locomotion})`;

const CREW_ROLE_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameCrewRole.Pilot, "Pilot"],
  [GameCrewRole.Gunner, "Gunner"],
  [GameCrewRole.Crew, "Crew"],
]);

/** Null without a seat, in a seat without a role, and for an unknown value of the game */
export const formatCrewRole = (crewRole: number) =>
  CREW_ROLE_TEXTS.get(crewRole) ?? null;
