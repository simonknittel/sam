import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import type {
  CapabilityId,
  PlayerVitals,
  StatValue,
  VehicleStatus,
} from "@sam-monorepo/domain";

/**
 * The derivations of the lineup status (see "Lineup status" of
 * `docs/architecture/remote-control-program/README.md`). The connector uploads raw
 * values (principle 15), thus the limits stay in the app.
 */

/**
 * The severity of a value of the popover and of an icon, from the best to
 * the worst. The order of the members is the order of the severities. Each
 * value has its own limits for the popover and for its effect on an icon.
 */
export enum LiveStatusSeverity {
  /** Green */
  None = "none",
  /** Yellow */
  Low = "low",
  /** Orange */
  Medium = "medium",
  /** Red */
  High = "high",
}

const SEVERITY_ORDER = Object.values(LiveStatusSeverity);

/**
 * The full health of the player: the maximum at full health in the
 * recordings of LIVE 4.10.3. An injury reduces the maximum, thus the
 * severity compares the current health with this value and not with the
 * maximum (50 of 50 is not good).
 */
const FULL_HEALTH = 100;

/** Below this ratio of the full health, the health is orange */
const CRITICAL_HEALTH_RATIO = 0.3;

/** Below this ratio of the full health, the health is yellow */
const IMPAIRED_HEALTH_RATIO = 0.7;

/** Below this ratio of the maximum oxygen, the oxygen is yellow */
const IMPAIRED_OXYGEN_RATIO = 0.3;

/** Outside of this range in °C, the body temperature is yellow */
const MINIMUM_NORMAL_BODY_TEMPERATURE = 35;
const MAXIMUM_NORMAL_BODY_TEMPERATURE = 39;

/** In beats each minute: from this pulse yellow, and from the second red */
const ELEVATED_HEART_RATE = 90;
const DANGEROUS_HEART_RATE = 170;

/**
 * The limits of the hunger and of the thirst (100 is full) in the popover:
 * below 40 yellow, below 25 orange, below 10 red. On the person icon: below
 * 25 yellow, below 10 orange.
 */
const LOW_SUPPLY = 40;
const VERY_LOW_SUPPLY = 25;
const EMPTY_SUPPLY = 10;

/** The decoys or the noise: below this count yellow, at 0 red */
const LOW_COUNTERMEASURE_COUNT = 3;

/**
 * The popover shows the pulse with no decimal and a value with a maximum
 * with one decimal. The limits compare the shown value, thus a pulse of 89.6
 * ("90") is yellow.
 */
export const HEART_RATE_DECIMALS = 0;
export const STAT_DECIMALS = 1;

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/** Null when the maximum is 0, because then the ratio has no meaning */
const getRatio = ({ current, maximum }: StatValue) =>
  maximum > 0 ? current / maximum : null;

const isBelowRatio = (stat: StatValue, limit: number) => {
  const ratio = getRatio(stat);
  return ratio !== null && ratio < limit;
};

/** For a value with one limit */
const getLimitSeverity = (isOutsideOfLimit: boolean) =>
  isOutsideOfLimit ? LiveStatusSeverity.Low : LiveStatusSeverity.None;

const getWorstSeverity = (severities: readonly LiveStatusSeverity[]) =>
  severities.reduce(
    (worst, severity) =>
      SEVERITY_ORDER.indexOf(severity) > SEVERITY_ORDER.indexOf(worst)
        ? severity
        : worst,
    LiveStatusSeverity.None,
  );

/**
 * The same severity in the popover and on the person icon. A health of 0
 * (dead) is the only value that gives the severity High to the person icon.
 * The game interface gives no "downed" yet, thus a health of 0 includes it.
 */
const getHealthSeverity = ({ current }: StatValue) => {
  if (current <= 0) return LiveStatusSeverity.High;
  if (current < CRITICAL_HEALTH_RATIO * FULL_HEALTH)
    return LiveStatusSeverity.Medium;
  if (current < IMPAIRED_HEALTH_RATIO * FULL_HEALTH)
    return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

const getHeartRateSeverity = (heartRate: number) => {
  const shownHeartRate = round(heartRate, HEART_RATE_DECIMALS);
  if (shownHeartRate >= DANGEROUS_HEART_RATE) return LiveStatusSeverity.High;
  if (shownHeartRate >= ELEVATED_HEART_RATE) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/**
 * The shown hunger or thirst. Null without a maximum: proto3 omits a missing
 * value, which then has the maximum 0, like the oxygen.
 */
const getShownSupply = ({ current, maximum }: StatValue) =>
  maximum > 0 ? round(current, STAT_DECIMALS) : null;

/** The hunger or the thirst in the popover */
const getSupplySeverity = (supply: StatValue) => {
  const shownSupply = getShownSupply(supply);
  if (shownSupply === null) return LiveStatusSeverity.None;
  if (shownSupply < EMPTY_SUPPLY) return LiveStatusSeverity.High;
  if (shownSupply < VERY_LOW_SUPPLY) return LiveStatusSeverity.Medium;
  if (shownSupply < LOW_SUPPLY) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/** The effect of the hunger or of the thirst on the person icon */
const getSupplyPersonSeverity = (supply: StatValue) => {
  const shownSupply = getShownSupply(supply);
  if (shownSupply === null) return LiveStatusSeverity.None;
  if (shownSupply < EMPTY_SUPPLY) return LiveStatusSeverity.Medium;
  if (shownSupply < VERY_LOW_SUPPLY) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/** Red without breathable air, for example outside or in the EVA */
const getBreathableAirSeverity = (hasBreathableAir: boolean) =>
  hasBreathableAir ? LiveStatusSeverity.None : LiveStatusSeverity.High;

/** The severities of the values of the vitals with limits, for the popover */
export interface VitalSeverities {
  readonly health: LiveStatusSeverity;
  readonly oxygen: LiveStatusSeverity;
  readonly hunger: LiveStatusSeverity;
  readonly thirst: LiveStatusSeverity;
  readonly bodyTemperature: LiveStatusSeverity;
  readonly heartRate: LiveStatusSeverity;
  readonly breathableAir: LiveStatusSeverity;
}

export const getVitalSeverities = (vitals: PlayerVitals): VitalSeverities => ({
  health: getHealthSeverity(vitals.health),
  oxygen: getLimitSeverity(isBelowRatio(vitals.oxygen, IMPAIRED_OXYGEN_RATIO)),
  hunger: getSupplySeverity(vitals.hunger),
  thirst: getSupplySeverity(vitals.thirst),
  bodyTemperature: getLimitSeverity(
    vitals.body_temperature < MINIMUM_NORMAL_BODY_TEMPERATURE ||
      vitals.body_temperature > MAXIMUM_NORMAL_BODY_TEMPERATURE,
  ),
  heartRate: getHeartRateSeverity(vitals.heart_rate),
  breathableAir: getBreathableAirSeverity(vitals.has_breathable_air),
});

/**
 * A health of 0. The game interface gives no "downed" yet, thus it includes
 * it. The person icon is then a skull.
 */
export const isDead = (vitals: PlayerVitals) => vitals.health.current <= 0;

/**
 * The person icon has the worst severity of the effects of the values. The
 * hunger and the thirst have their own limits for the icon, and the pulse
 * and the breathable air have no effect. Only a health of 0 gives High.
 */
export const getPersonSeverity = (vitals: PlayerVitals): LiveStatusSeverity => {
  const { health, oxygen, bodyTemperature } = getVitalSeverities(vitals);

  return getWorstSeverity([
    health,
    oxygen,
    bodyTemperature,
    getSupplyPersonSeverity(vitals.hunger),
    getSupplyPersonSeverity(vitals.thirst),
  ]);
};

export type Countermeasures = NonNullable<VehicleStatus["countermeasures"]>;

const getCountermeasureSeverity = (count: number) => {
  if (count <= 0) return LiveStatusSeverity.High;
  if (count < LOW_COUNTERMEASURE_COUNT) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/** The severities of the countermeasures, for the popover */
export interface CountermeasureSeverities {
  readonly decoys: LiveStatusSeverity;
  readonly noise: LiveStatusSeverity;
}

export const getCountermeasureSeverities = ({
  decoys,
  noise,
}: Countermeasures): CountermeasureSeverities => ({
  decoys: getCountermeasureSeverity(decoys),
  noise: getCountermeasureSeverity(noise),
});

/**
 * The hull and the shields are ratios from 0 to 1. Like the health of the
 * player: below 70 % yellow, below 30 % orange, at 0 red. The limits compare
 * the shown percent, thus 69.6 % ("70 %") is green.
 */
const IMPAIRED_SHIP_PERCENT = 70;
const CRITICAL_SHIP_PERCENT = 30;

const getShipRatioSeverity = (ratio: number) => {
  const shownPercent = round(ratio * 100, 0);
  if (shownPercent <= 0) return LiveStatusSeverity.High;
  if (shownPercent < CRITICAL_SHIP_PERCENT) return LiveStatusSeverity.Medium;
  if (shownPercent < IMPAIRED_SHIP_PERCENT) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/** The severities of the hull and of the shields, for the popover */
export interface ShipValueSeverities {
  readonly hullHealth: LiveStatusSeverity;
  /** Shields without power (for example in NAV mode) are yellow */
  readonly shields: LiveStatusSeverity;
}

export const getShipValueSeverities = (
  vehicle: VehicleStatus,
): ShipValueSeverities => ({
  hullHealth: getShipRatioSeverity(vehicle.hull_health),
  shields: vehicle.power.shields
    ? getShipRatioSeverity(vehicle.shields.total)
    : LiveStatusSeverity.Low,
});

/**
 * The severity of the ship icon: the worst of the hull, of the shields, and
 * of the countermeasures. Only the hull makes it orange or red. Weak, empty
 * or unpowered shields make it yellow, and the countermeasures when one kind
 * is used up. A seat without countermeasures (for example a turret) has only
 * the hull and the shields.
 */
export const getShipSeverity = (vehicle: VehicleStatus): LiveStatusSeverity => {
  const { hullHealth, shields } = getShipValueSeverities(vehicle);
  const countermeasures = vehicle.countermeasures;

  return getWorstSeverity([
    hullHealth,
    getLimitSeverity(shields !== LiveStatusSeverity.None),
    countermeasures === null
      ? LiveStatusSeverity.None
      : getLimitSeverity(
          countermeasures.decoys <= 0 || countermeasures.noise <= 0,
        ),
  ]);
};

/** The statuses of a state without a value */
export type StatusWithoutValue = Extract<
  CurrentStateView<CapabilityId.PlayerStatus>,
  { readonly state: null }
>["status"];

/**
 * A part of `player_status` with the status of the state: the vitals for
 * the person, or the vehicle for the ship
 */
export type PlayerStatusPartView<Part> =
  | { readonly status: StatusWithoutValue; readonly value: null }
  | {
      readonly status: CurrentStateStatus.Stale | CurrentStateStatus.Current;
      readonly value: Part;
    };

export interface PlayerStatusParts {
  readonly vitals: PlayerStatusPartView<PlayerVitals>;
  readonly vehicle: PlayerStatusPartView<VehicleStatus>;
}

const getPartView = <Part>(
  status: CurrentStateStatus.Stale | CurrentStateStatus.Current,
  value: Part | null,
): PlayerStatusPartView<Part> =>
  value === null
    ? { status: CurrentStateStatus.NoValue, value: null }
    : { status, value };

/**
 * The person and the ship of the lineup status come from one `player_status`.
 * An empty part shows like a state without a value: the game gives no vitals,
 * or the player sits in no powered vehicle.
 */
export const getPlayerStatusParts = (
  view: CurrentStateView<CapabilityId.PlayerStatus>,
): PlayerStatusParts => {
  if (view.state === null) {
    const partView = { status: view.status, value: null };
    return { vitals: partView, vehicle: partView };
  }

  const { vitals, vehicle } = view.state.value;
  return {
    vitals: getPartView(view.status, vitals),
    vehicle: getPartView(view.status, vehicle),
  };
};
