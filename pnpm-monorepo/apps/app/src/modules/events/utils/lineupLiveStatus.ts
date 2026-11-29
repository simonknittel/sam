import type { PlayerVitalsValue, StatValue } from "@sam-monorepo/domain";

/**
 * The derivations of the lineup status (see "Lineup status" of
 * `docs/remote-control-program/README.md`). The connector uploads raw
 * values (principle 15), thus the limits stay in the app.
 */

/**
 * The level of a vital value and of the person icon, from the best to the
 * worst. The order of the members is the order of the levels.
 */
export enum VitalLevel {
  /** Green */
  Normal = "normal",
  /** Yellow */
  Impaired = "impaired",
  /** Orange */
  Critical = "critical",
  /**
   * Red: a health of 0. The game interface gives no "downed" yet, thus this
   * level includes it.
   */
  Dead = "dead",
}

const VITAL_LEVEL_ORDER = Object.values(VitalLevel);

/**
 * The full health of the player: the maximum at full health in the
 * recordings of LIVE 4.10.3. An injury reduces the maximum, thus the levels
 * compare the current health with this value and not with the maximum (50 of
 * 50 is not good).
 */
const FULL_HEALTH = 100;

/** Below this ratio of the full health, the health is critical */
const CRITICAL_HEALTH_RATIO = 0.3;

/** Below this ratio of the full health, the health is impaired */
const IMPAIRED_HEALTH_RATIO = 0.7;

/** Below this ratio of the maximum oxygen, the oxygen is impaired */
const IMPAIRED_OXYGEN_RATIO = 0.3;

/** Below this value of 100 (100 is full), the value is impaired */
const IMPAIRED_HUNGER = 25;
const IMPAIRED_THIRST = 25;

/** Outside of this range in °C, the body temperature is impaired */
const MINIMUM_NORMAL_BODY_TEMPERATURE = 35;
const MAXIMUM_NORMAL_BODY_TEMPERATURE = 39;

/** Null when the maximum is 0, because then the ratio has no meaning */
const getRatio = ({ current, maximum }: StatValue) =>
  maximum > 0 ? current / maximum : null;

const isBelowRatio = (stat: StatValue, limit: number) => {
  const ratio = getRatio(stat);
  return ratio !== null && ratio < limit;
};

const getHealthLevel = ({ current }: StatValue) => {
  if (current <= 0) return VitalLevel.Dead;
  if (current < CRITICAL_HEALTH_RATIO * FULL_HEALTH) return VitalLevel.Critical;
  if (current < IMPAIRED_HEALTH_RATIO * FULL_HEALTH) return VitalLevel.Impaired;
  return VitalLevel.Normal;
};

/** A value other than the health is at most impaired */
const getLimitLevel = (isOutsideOfLimit: boolean) =>
  isOutsideOfLimit ? VitalLevel.Impaired : VitalLevel.Normal;

/** The levels of the values of the vitals that have a limit */
export interface VitalLevels {
  readonly health: VitalLevel;
  readonly oxygen: VitalLevel;
  readonly hunger: VitalLevel;
  readonly thirst: VitalLevel;
  readonly bodyTemperature: VitalLevel;
}

export const getVitalLevels = (vitals: PlayerVitalsValue): VitalLevels => ({
  health: getHealthLevel(vitals.health),
  oxygen: getLimitLevel(isBelowRatio(vitals.oxygen, IMPAIRED_OXYGEN_RATIO)),
  hunger: getLimitLevel(vitals.hunger.current < IMPAIRED_HUNGER),
  thirst: getLimitLevel(vitals.thirst.current < IMPAIRED_THIRST),
  bodyTemperature: getLimitLevel(
    vitals.body_temperature < MINIMUM_NORMAL_BODY_TEMPERATURE ||
      vitals.body_temperature > MAXIMUM_NORMAL_BODY_TEMPERATURE,
  ),
});

/** The person icon has the worst level of the values */
export const getPersonLevel = (vitals: PlayerVitalsValue): VitalLevel => {
  const { health, oxygen, hunger, thirst, bodyTemperature } =
    getVitalLevels(vitals);

  return [oxygen, hunger, thirst, bodyTemperature].reduce(
    (worst, level) =>
      VITAL_LEVEL_ORDER.indexOf(level) > VITAL_LEVEL_ORDER.indexOf(worst)
        ? level
        : worst,
    health,
  );
};
