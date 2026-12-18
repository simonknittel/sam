import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import { GameLocomotion, GameMasterMode } from "@sam-monorepo/domain";
import type { IconType } from "react-icons";
import {
  FaArrowsUpDownLeftRight,
  FaBolt,
  FaBurst,
  FaChair,
  FaCloudSun,
  FaCrosshairs,
  FaDroplet,
  FaFireFlameSimple,
  FaGasPump,
  FaGaugeHigh,
  FaGaugeSimple,
  FaHeart,
  FaHeartPulse,
  FaLightbulb,
  FaLinkSlash,
  FaLungs,
  FaMountain,
  FaPersonWalking,
  FaPowerOff,
  FaRocket,
  FaShieldHalved,
  FaSliders,
  FaTemperatureHalf,
  FaUtensils,
  FaWaveSquare,
  FaWeightHanging,
  FaWind,
  FaWrench,
} from "react-icons/fa6";
import {
  LiveStatusSeverity,
  type StatusWithoutValue,
} from "../../utils/lineupLiveStatus";

/**
 * The ship of the cell and of the popover: the icon of the org fleet in the
 * guide of the fleet
 */
export const LINEUP_SHIP_ICON: IconType = FaRocket;

/** The rows of the popover */
export enum LiveStatusField {
  Health = "health",
  Oxygen = "oxygen",
  Hunger = "hunger",
  Thirst = "thirst",
  BodyTemperature = "body_temperature",
  HeartRate = "heart_rate",
  Gravity = "gravity",
  Pressure = "pressure",
  Locomotion = "locomotion",
  Seat = "seat",
  OutsideTemperature = "outside_temperature",
  BreathableAir = "breathable_air",
  VehicleName = "vehicle_name",
  Speed = "speed",
  HydrogenFuel = "hydrogen_fuel",
  Boost = "boost",
  GLoad = "g_load",
  AltitudeAboveGround = "altitude_above_ground",
  Decoys = "decoys",
  Noise = "noise",
  MainPower = "main_power",
  ThrusterPower = "thruster_power",
  WeaponPower = "weapon_power",
  ShieldPower = "shield_power",
  HullHealth = "hull_health",
  Lights = "lights",
  Decoupled = "decoupled",
  MasterMode = "master_mode",
}

interface LiveStatusFieldLabel {
  readonly label: string;
  /** Decorative: the label tells the field */
  readonly icon: IconType;
}

export const LIVE_STATUS_FIELD_LABELS: Readonly<
  Record<LiveStatusField, LiveStatusFieldLabel>
> = {
  [LiveStatusField.Health]: { label: "Gesundheit", icon: FaHeart },
  [LiveStatusField.Oxygen]: { label: "Sauerstoff", icon: FaWind },
  [LiveStatusField.Hunger]: { label: "Hunger", icon: FaUtensils },
  [LiveStatusField.Thirst]: { label: "Durst", icon: FaDroplet },
  [LiveStatusField.BodyTemperature]: {
    label: "Körpertemperatur",
    icon: FaTemperatureHalf,
  },
  [LiveStatusField.HeartRate]: { label: "Puls", icon: FaHeartPulse },
  [LiveStatusField.Gravity]: { label: "Schwerkraft", icon: FaWeightHanging },
  [LiveStatusField.Pressure]: { label: "Druck", icon: FaGaugeSimple },
  [LiveStatusField.Locomotion]: {
    label: "Fortbewegung",
    icon: FaPersonWalking,
  },
  [LiveStatusField.Seat]: { label: "Sitz", icon: FaChair },
  [LiveStatusField.OutsideTemperature]: {
    label: "Außentemperatur",
    icon: FaCloudSun,
  },
  [LiveStatusField.BreathableAir]: { label: "Atembare Luft", icon: FaLungs },
  [LiveStatusField.VehicleName]: { label: "Modell", icon: LINEUP_SHIP_ICON },
  [LiveStatusField.Speed]: { label: "Geschwindigkeit", icon: FaGaugeHigh },
  [LiveStatusField.HydrogenFuel]: { label: "Hydrogen", icon: FaGasPump },
  [LiveStatusField.Boost]: { label: "Boost", icon: FaBolt },
  [LiveStatusField.GLoad]: {
    label: "G-Force",
    icon: FaArrowsUpDownLeftRight,
  },
  [LiveStatusField.AltitudeAboveGround]: { label: "Höhe", icon: FaMountain },
  [LiveStatusField.Decoys]: { label: "Decoys", icon: FaBurst },
  [LiveStatusField.Noise]: { label: "Noise", icon: FaWaveSquare },
  [LiveStatusField.MainPower]: { label: "Energie", icon: FaPowerOff },
  [LiveStatusField.ThrusterPower]: {
    label: "Triebwerke",
    icon: FaFireFlameSimple,
  },
  [LiveStatusField.WeaponPower]: { label: "Waffen", icon: FaCrosshairs },
  [LiveStatusField.ShieldPower]: { label: "Schilde", icon: FaShieldHalved },
  [LiveStatusField.HullHealth]: { label: "Hull", icon: FaWrench },
  [LiveStatusField.Lights]: { label: "Beleuchtung", icon: FaLightbulb },
  [LiveStatusField.Decoupled]: { label: "Decoupled", icon: FaLinkSlash },
  [LiveStatusField.MasterMode]: { label: "Mode", icon: FaSliders },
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
 * The texts for screen readers of the person icon. Only a health of 0 gives
 * the severity High.
 */
export const PERSON_SEVERITY_TEXTS: Readonly<
  Record<LiveStatusSeverity, string>
> = {
  [LiveStatusSeverity.None]: "Vitalwerte in Ordnung",
  [LiveStatusSeverity.Low]: "Vitalwerte auffällig",
  [LiveStatusSeverity.Medium]: "Vitalwerte kritisch",
  [LiveStatusSeverity.High]: "Tot",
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

/** The values of the game that the recordings show. Each other value shows as a number. */
const MASTER_MODE_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameMasterMode.Scm, "SCM"],
  [GameMasterMode.Nav, "NAV"],
]);

export const formatMasterMode = (masterMode: number) =>
  MASTER_MODE_TEXTS.get(masterMode) ?? `Unbekannt (${masterMode})`;

/**
 * The values of the game that the recordings show. The schema accepts each
 * value, thus an other value shows as a number.
 */
const LOCOMOTION_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameLocomotion.OnFoot, "Zu Fuß"],
  [GameLocomotion.Eva, "EVA"],
  [GameLocomotion.Seated, "Sitzt"],
]);

export const formatLocomotion = (locomotion: number) =>
  LOCOMOTION_TEXTS.get(locomotion) ?? `Unbekannt (${locomotion})`;
