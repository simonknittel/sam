import type { PlayerVitalsValue, StatValue } from "@sam-monorepo/domain";

/**
 * The derivations of the lineup status (see "Lineup status" of
 * `docs/remote-control-program/README.md`). The connector uploads raw
 * values (principle 15), thus the limits stay in the app.
 */

/** The color of the person icon */
export enum PersonCondition {
  /** Green */
  Normal = "normal",
  /** Yellow */
  Impaired = "impaired",
  /** Red */
  Critical = "critical",
}

/** Below this ratio of the maximum health, the condition is critical */
const CRITICAL_HEALTH_RATIO = 0.3;

/** Below this ratio of the maximum health, the condition is impaired */
const IMPAIRED_HEALTH_RATIO = 0.7;

/** Below this ratio of the maximum oxygen, the condition is impaired */
const IMPAIRED_OXYGEN_RATIO = 0.3;

/** Below this value of 100 (100 is full), the condition is impaired */
const IMPAIRED_HUNGER = 25;
const IMPAIRED_THIRST = 25;

/** Outside of this range in °C, the condition is impaired */
const MINIMUM_NORMAL_BODY_TEMPERATURE = 35;
const MAXIMUM_NORMAL_BODY_TEMPERATURE = 39;

/** Null when the maximum is 0, because then the ratio has no meaning */
const getRatio = ({ current, maximum }: StatValue) =>
  maximum > 0 ? current / maximum : null;

const isBelowRatio = (stat: StatValue, limit: number) => {
  const ratio = getRatio(stat);
  return ratio !== null && ratio < limit;
};

/**
 * The health gives the color. Each other value outside of its limit makes
 * the condition at least impaired. The game interface gives no "downed"
 * and no "dead" yet: a health of 0 is critical.
 */
export const getPersonCondition = (
  vitals: PlayerVitalsValue,
): PersonCondition => {
  if (
    vitals.health.current <= 0 ||
    isBelowRatio(vitals.health, CRITICAL_HEALTH_RATIO)
  )
    return PersonCondition.Critical;

  if (
    isBelowRatio(vitals.health, IMPAIRED_HEALTH_RATIO) ||
    isBelowRatio(vitals.oxygen, IMPAIRED_OXYGEN_RATIO) ||
    vitals.hunger.current < IMPAIRED_HUNGER ||
    vitals.thirst.current < IMPAIRED_THIRST ||
    vitals.body_temperature < MINIMUM_NORMAL_BODY_TEMPERATURE ||
    vitals.body_temperature > MAXIMUM_NORMAL_BODY_TEMPERATURE
  )
    return PersonCondition.Impaired;

  return PersonCondition.Normal;
};

/**
 * The manufacturer codes at the start of the class names of the game, for
 * example `AEGS` of `AEGS_Tiburon`
 */
const MANUFACTURER_NAMES: ReadonlyMap<string, string> = new Map([
  ["AEGS", "Aegis"],
  ["ANVL", "Anvil"],
  ["ARGO", "Argo"],
  ["BANU", "Banu"],
  ["CNOU", "Consolidated Outland"],
  ["CRUS", "Crusader"],
  ["DRAK", "Drake"],
  ["ESPR", "Esperia"],
  ["GAMA", "Gatac"],
  ["GRIN", "Greycat"],
  ["KRIG", "Kruger"],
  ["MISC", "MISC"],
  ["MRAI", "Mirai"],
  ["ORIG", "Origin"],
  ["RSI", "Roberts Space Industries"],
  ["TMBL", "Tumbril"],
  ["VNCL", "Vanduul"],
  ["XIAN", "Aopoa"],
  ["XNAA", "Aopoa"],
]);

const CLASS_NAME_SEPARATOR = "_";

/**
 * For example `AEGS_Tiburon` as "Aegis Tiburon". A class name without a
 * known manufacturer code stays as it is.
 */
export const formatVehicleClassName = (className: string) => {
  const [code, ...nameParts] = className.split(CLASS_NAME_SEPARATOR);
  const manufacturerName = MANUFACTURER_NAMES.get(code);
  if (manufacturerName === undefined || nameParts.length <= 0)
    return className;

  return [manufacturerName, ...nameParts].join(" ");
};

/** The part of a seat name that names the kind of the seat, for example `SeatDashboard` */
const SEAT_PART_PREFIX = "Seat";

/**
 * For example `AEGS_Tiburon_SeatDashboard_Pilot` as "Aegis Tiburon · Pilot".
 * A seat name without a seat part shows its parts with spaces.
 */
export const formatSeatName = (seatName: string) => {
  const parts = seatName.split(CLASS_NAME_SEPARATOR);
  const seatPartIndex = parts.findIndex((part) =>
    part.startsWith(SEAT_PART_PREFIX),
  );
  if (seatPartIndex <= 0) return parts.join(" ");

  const vehicleName = formatVehicleClassName(
    parts.slice(0, seatPartIndex).join(CLASS_NAME_SEPARATOR),
  );
  const roleParts = parts.slice(seatPartIndex + 1);

  return roleParts.length > 0
    ? `${vehicleName} · ${roleParts.join(" ")}`
    : vehicleName;
};
