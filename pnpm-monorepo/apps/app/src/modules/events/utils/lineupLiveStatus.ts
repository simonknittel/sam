import type {
  PlayerVitalsValue,
  ShipStatusValue,
  StatValue,
} from "@sam-monorepo/domain";

/**
 * The derivations of the lineup status (see "Lineup status" of
 * `docs/remote-control-program/README.md`). The connector uploads raw
 * values (principle 15), thus the limits stay in the app.
 */

/**
 * The level of a value with a limit, of the person icon and of the ship
 * icon, from the best to the worst. The order of the members is the order of
 * the levels.
 */
export enum LiveStatusLevel {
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

const LIVE_STATUS_LEVEL_ORDER = Object.values(LiveStatusLevel);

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
  if (current <= 0) return LiveStatusLevel.Dead;
  if (current < CRITICAL_HEALTH_RATIO * FULL_HEALTH)
    return LiveStatusLevel.Critical;
  if (current < IMPAIRED_HEALTH_RATIO * FULL_HEALTH)
    return LiveStatusLevel.Impaired;
  return LiveStatusLevel.Normal;
};

/** A value other than the health is at most impaired */
const getLimitLevel = (isOutsideOfLimit: boolean) =>
  isOutsideOfLimit ? LiveStatusLevel.Impaired : LiveStatusLevel.Normal;

const getWorstLevel = (
  first: LiveStatusLevel,
  others: readonly LiveStatusLevel[],
) =>
  others.reduce(
    (worst, level) =>
      LIVE_STATUS_LEVEL_ORDER.indexOf(level) >
      LIVE_STATUS_LEVEL_ORDER.indexOf(worst)
        ? level
        : worst,
    first,
  );

/** The levels of the values of the vitals that have a limit */
export interface VitalLevels {
  readonly health: LiveStatusLevel;
  readonly oxygen: LiveStatusLevel;
  readonly hunger: LiveStatusLevel;
  readonly thirst: LiveStatusLevel;
  readonly bodyTemperature: LiveStatusLevel;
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
export const getPersonLevel = (vitals: PlayerVitalsValue): LiveStatusLevel => {
  const { health, oxygen, hunger, thirst, bodyTemperature } =
    getVitalLevels(vitals);

  return getWorstLevel(health, [oxygen, hunger, thirst, bodyTemperature]);
};

/** The powered vehicle of a `ship_status` */
export type ShipVehicle = NonNullable<ShipStatusValue["vehicle"]>;

export type Countermeasures = NonNullable<ShipVehicle["countermeasures"]>;

/** The level of the countermeasures. Yellow when one kind is used up. */
export type CountermeasureLevel = ReturnType<typeof getLimitLevel>;

export interface CountermeasureLevels {
  readonly decoys: CountermeasureLevel;
  readonly noise: CountermeasureLevel;
}

export const getCountermeasureLevels = ({
  decoys,
  noise,
}: Countermeasures): CountermeasureLevels => ({
  decoys: getLimitLevel(decoys <= 0),
  noise: getLimitLevel(noise <= 0),
});

/**
 * The ship icon has the worst level of the countermeasures. Null without
 * countermeasures (a seat that does not control them, for example a turret):
 * then the icon is neutral.
 */
export const getShipLevel = (
  vehicle: ShipVehicle,
): CountermeasureLevel | null => {
  if (vehicle.countermeasures === null) return null;

  const { decoys, noise } = getCountermeasureLevels(vehicle.countermeasures);
  return decoys === LiveStatusLevel.Impaired ||
    noise === LiveStatusLevel.Impaired
    ? LiveStatusLevel.Impaired
    : LiveStatusLevel.Normal;
};
