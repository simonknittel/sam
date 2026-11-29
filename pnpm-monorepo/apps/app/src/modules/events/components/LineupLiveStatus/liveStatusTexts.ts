import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import { GameLocomotion } from "@sam-monorepo/domain";
import type { IconType } from "react-icons";
import {
  FaArrowsUpDownLeftRight,
  FaBolt,
  FaChair,
  FaCloudSun,
  FaDroplet,
  FaGasPump,
  FaGaugeHigh,
  FaGaugeSimple,
  FaHeart,
  FaHeartPulse,
  FaLungs,
  FaMountain,
  FaPersonWalking,
  FaRocket,
  FaTemperatureHalf,
  FaUtensils,
  FaWeightHanging,
  FaWind,
} from "react-icons/fa6";
import { VitalLevel } from "../../utils/lineupLiveStatus";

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
  VehicleClass = "vehicle_class",
  Speed = "speed",
  HydrogenFuel = "hydrogen_fuel",
  Boost = "boost",
  GLoad = "g_load",
  AltitudeAboveGround = "altitude_above_ground",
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
  [LiveStatusField.VehicleClass]: { label: "Modell", icon: LINEUP_SHIP_ICON },
  [LiveStatusField.Speed]: { label: "Geschwindigkeit", icon: FaGaugeHigh },
  [LiveStatusField.HydrogenFuel]: { label: "Wasserstoff", icon: FaGasPump },
  [LiveStatusField.Boost]: { label: "Boost", icon: FaBolt },
  [LiveStatusField.GLoad]: {
    label: "G-Kraft",
    icon: FaArrowsUpDownLeftRight,
  },
  [LiveStatusField.AltitudeAboveGround]: {
    label: "Höhe über Grund",
    icon: FaMountain,
  },
};

/** The statuses without a value, which the popover shows instead of the values */
export type StatusWithoutValue =
  | CurrentStateStatus.Loading
  | CurrentStateStatus.Unavailable
  | CurrentStateStatus.NotShared
  | CurrentStateStatus.NoValue;

export const STATUS_WITHOUT_VALUE_TEXTS: Readonly<
  Record<StatusWithoutValue, string>
> = {
  [CurrentStateStatus.Loading]: "Wird geladen …",
  [CurrentStateStatus.Unavailable]: "Nicht verfügbar",
  [CurrentStateStatus.NotShared]: "Nicht geteilt",
  [CurrentStateStatus.NoValue]: "Keine Live-Daten",
};

/** The texts for screen readers of the person icon */
export const PERSON_LEVEL_TEXTS: Readonly<Record<VitalLevel, string>> = {
  [VitalLevel.Normal]: "Vitalwerte in Ordnung",
  [VitalLevel.Impaired]: "Vitalwerte auffällig",
  [VitalLevel.Critical]: "Gesundheit kritisch",
  [VitalLevel.Dead]: "Tot",
};

/** The texts for screen readers of a colored value of the popover */
export const VALUE_LEVEL_TEXTS: Readonly<Record<VitalLevel, string>> = {
  [VitalLevel.Normal]: "in Ordnung",
  [VitalLevel.Impaired]: "auffällig",
  [VitalLevel.Critical]: "kritisch",
  [VitalLevel.Dead]: "tot",
};

export const STALE_PERSON_TEXT = "Vitalwerte veraltet";

/**
 * The values of the game that the recordings show. The schema accepts each
 * value, thus an other value shows as a number.
 */
const LOCOMOTION_TEXTS: ReadonlyMap<number, string> = new Map([
  [GameLocomotion.OnFoot, "Zu Fuß"],
  [GameLocomotion.Seated, "Sitzt"],
]);

export const formatLocomotion = (locomotion: number) =>
  LOCOMOTION_TEXTS.get(locomotion) ?? `Unbekannt (${locomotion})`;
