import {
  GameEventType,
  isOutsideOfUniverse,
  type CapabilityId,
  type GameDebugInfo,
  type LifeEvent,
  type LocationValue,
  type PlayerVitals,
  type StatValue,
  type TrackedContract,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import {
  CurrentStateStatus,
  type CurrentStateView,
} from "../consumer/currentStates";

/**
 * The derivations of the lineup status (see "Lineup status" of
 * `docs/architecture/remote-control-program/README.md`). The popover of the
 * lineup and of the friend list, the Game MFD and the Game Telemetry
 * Inspector use the same limits. The connector uploads raw values (principle
 * 15), thus the limits stay in the app. The limits of the health, the
 * oxygen, the body temperature, the fuel, the outside temperature and the
 * radiation are the limits of the official display of the game
 * (`fields.toml` of the SDK `cig-oss/starcitizen-sdk`, tag `sc-5.0.4`). The
 * SDK has no limits for the other values.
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
 * The limits of a value for the severities. A level without a limit is
 * absent. The limits are inclusive: a value at the limit has the severity.
 */
interface SeverityLimits {
  readonly low?: number;
  readonly medium?: number;
  readonly high?: number;
}

/** For a value that is bad when it is low, for example the health */
const getLowValueSeverity = (
  value: number,
  { low, medium, high }: SeverityLimits,
) => {
  if (high !== undefined && value <= high) return LiveStatusSeverity.High;
  if (medium !== undefined && value <= medium) return LiveStatusSeverity.Medium;
  if (low !== undefined && value <= low) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/** For a value that is bad when it is high, for example the body temperature */
const getHighValueSeverity = (
  value: number,
  { low, medium, high }: SeverityLimits,
) => {
  if (high !== undefined && value >= high) return LiveStatusSeverity.High;
  if (medium !== undefined && value >= medium) return LiveStatusSeverity.Medium;
  if (low !== undefined && value >= low) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/**
 * The official limits of the health and of the oxygen in percent. The
 * maximum of the health falls with an injury, thus the limits compare the
 * current health and not the ratio (50 of 50 is not good).
 */
const VITALS_LIMITS: SeverityLimits = { low: 50, medium: 25, high: 10 };

/** The official limits of the body temperature in °C */
const LOW_BODY_TEMPERATURE_LIMITS: SeverityLimits = {
  low: 35.5,
  medium: 35,
  high: 34,
};
const HIGH_BODY_TEMPERATURE_LIMITS: SeverityLimits = {
  low: 38,
  medium: 39,
  high: 40,
};

/** The official limits of the outside temperature in °C */
const LOW_OUTSIDE_TEMPERATURE_LIMITS: SeverityLimits = { low: -20 };
const HIGH_OUTSIDE_TEMPERATURE_LIMITS: SeverityLimits = { low: 40 };

/** The official limits of the radiation dose rate */
const RADIATION_LIMITS: SeverityLimits = { low: 0.3, medium: 0.7, high: 1.5 };

/** The official limits of the hydrogen and of the quantum fuel in percent */
const FUEL_LIMITS: SeverityLimits = { low: 50, medium: 20 };

/** In beats each minute: from this pulse yellow, and from the second red */
const HEART_RATE_LIMITS: SeverityLimits = { low: 90, high: 170 };

/**
 * The limits of the hunger and of the thirst (100 is full) in the popover:
 * below 40 yellow, below 25 orange, below 10 red. On the person icon: below
 * 25 yellow, below 10 orange.
 */
const LOW_SUPPLY = 40;
const VERY_LOW_SUPPLY = 25;
const EMPTY_SUPPLY = 10;

/** The CrimeStat from 0 to 5: from 1 yellow, from 3 orange, from 4 red */
const CRIME_STAT_LIMITS: SeverityLimits = { low: 1, medium: 3, high: 4 };

/** The decoys or the noise: below this count yellow, at 0 red */
const LOW_COUNTERMEASURE_COUNT = 3;

/**
 * The decimals of the values in the popover. The limits compare the shown
 * value, thus a pulse of 89.6 ("90") is yellow.
 */
const HEART_RATE_DECIMALS = 0;
export const STAT_DECIMALS = 1;
export const TEMPERATURE_DECIMALS = 1;
export const RADIATION_DECIMALS = 3;

/** A percent in the popover has no decimals */
const PERCENT_DECIMALS = 0;

const round = (value: number, decimals: number) => {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
};

/** The shown percent of a ratio from 0 to 1 */
const getShownPercent = (ratio: number) => round(ratio * 100, PERCENT_DECIMALS);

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

/** The current health from 0 to 100 (see `VITALS_LIMITS`) */
const getHealthSeverity = ({ current }: StatValue) =>
  getLowValueSeverity(round(current, STAT_DECIMALS), VITALS_LIMITS);

/**
 * The blood oxygen has the maximum 1. Null without a maximum: proto3 omits a
 * missing value, which then has the maximum 0.
 */
const getOxygenSeverity = ({ current, maximum }: StatValue) =>
  maximum > 0
    ? getLowValueSeverity(getShownPercent(current / maximum), VITALS_LIMITS)
    : LiveStatusSeverity.None;

const getBodyTemperatureSeverity = (bodyTemperature: number) => {
  const shownTemperature = round(bodyTemperature, TEMPERATURE_DECIMALS);
  return getWorstSeverity([
    getLowValueSeverity(shownTemperature, LOW_BODY_TEMPERATURE_LIMITS),
    getHighValueSeverity(shownTemperature, HIGH_BODY_TEMPERATURE_LIMITS),
  ]);
};

const getOutsideTemperatureSeverity = (outsideTemperature: number) => {
  const shownTemperature = round(outsideTemperature, TEMPERATURE_DECIMALS);
  return getWorstSeverity([
    getLowValueSeverity(shownTemperature, LOW_OUTSIDE_TEMPERATURE_LIMITS),
    getHighValueSeverity(shownTemperature, HIGH_OUTSIDE_TEMPERATURE_LIMITS),
  ]);
};

const getHeartRateSeverity = (heartRate: number) =>
  getHighValueSeverity(
    round(heartRate, HEART_RATE_DECIMALS),
    HEART_RATE_LIMITS,
  );

const getRadiationSeverity = (radiationRate: number) =>
  getHighValueSeverity(
    round(radiationRate, RADIATION_DECIMALS),
    RADIATION_LIMITS,
  );

/** The hydrogen fuel or the quantum fuel, a ratio from 0 to 1. Null: the game gives none. */
const getFuelSeverity = (fuel: number | null) =>
  fuel === null
    ? LiveStatusSeverity.None
    : getLowValueSeverity(getShownPercent(fuel), FUEL_LIMITS);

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

const getCrimeStatSeverity = (crimeStat: number) =>
  getHighValueSeverity(crimeStat, CRIME_STAT_LIMITS);

/** The severities of the values of the vitals with limits, for the popover */
export interface VitalSeverities {
  readonly health: LiveStatusSeverity;
  readonly oxygen: LiveStatusSeverity;
  readonly hunger: LiveStatusSeverity;
  readonly thirst: LiveStatusSeverity;
  readonly bodyTemperature: LiveStatusSeverity;
  readonly heartRate: LiveStatusSeverity;
  readonly outsideTemperature: LiveStatusSeverity;
  readonly radiation: LiveStatusSeverity;
  readonly breathableAir: LiveStatusSeverity;
  readonly crimeStat: LiveStatusSeverity;
}

export const getVitalSeverities = (vitals: PlayerVitals): VitalSeverities => ({
  health: getHealthSeverity(vitals.health),
  oxygen: getOxygenSeverity(vitals.oxygen),
  hunger: getSupplySeverity(vitals.hunger),
  thirst: getSupplySeverity(vitals.thirst),
  bodyTemperature: getBodyTemperatureSeverity(vitals.body_temperature),
  heartRate: getHeartRateSeverity(vitals.heart_rate),
  outsideTemperature: getOutsideTemperatureSeverity(vitals.outside_temperature),
  radiation: getRadiationSeverity(vitals.ambient_radiation_rate),
  breathableAir: getBreathableAirSeverity(vitals.has_breathable_air),
  crimeStat: getCrimeStatSeverity(vitals.crime_stat),
});

/**
 * Whether the player lives, from the last life event (decision 70). The
 * game gives no event when a medic revives a downed player, thus the player
 * stays downed until the next life event, for example the respawn.
 */
export enum LifeState {
  /** Also without a life event, for example before the first spawn */
  Alive = "alive",
  Downed = "downed",
  Dead = "dead",
}

export const getLifeState = (lastLifeEvent: LifeEvent | null): LifeState => {
  switch (lastLifeEvent?.type) {
    case GameEventType.ActorDead:
      return LifeState.Dead;
    case GameEventType.ActorDowned:
      return LifeState.Downed;
    // Spawn, respawn, no event, and an unknown value of the game
    default:
      return LifeState.Alive;
  }
};

/**
 * The person icon has the worst severity of the effects of the values. The
 * hunger and the thirst have their own limits for the icon. The pulse, the
 * breathable air, the outside temperature and the radiation have no effect.
 * A downed or dead player has its own icon (see `getLifeState()`).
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
 * The hull and the shields are ratios from 0 to 1. The SDK of the game has
 * no limits for them: below 70 % yellow, below 30 % orange, at 0 red. The
 * limits compare the shown percent, thus 69.6 % ("70 %") is green.
 */
const IMPAIRED_SHIP_PERCENT = 70;
const CRITICAL_SHIP_PERCENT = 30;

export const getShipRatioSeverity = (ratio: number) => {
  const shownPercent = getShownPercent(ratio);
  if (shownPercent <= 0) return LiveStatusSeverity.High;
  if (shownPercent < CRITICAL_SHIP_PERCENT) return LiveStatusSeverity.Medium;
  if (shownPercent < IMPAIRED_SHIP_PERCENT) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
};

/**
 * The severities of the hull, of the shields and of the fuel, for the
 * popover. A value that the game does not give (for example the shields of a
 * vehicle without shields) has the severity None.
 */
export interface ShipValueSeverities {
  readonly hullHealth: LiveStatusSeverity;
  /** Shields without power (for example in NAV mode) are yellow */
  readonly shields: LiveStatusSeverity;
  readonly hydrogenFuel: LiveStatusSeverity;
  readonly quantumFuel: LiveStatusSeverity;
  /** Red when the reserves are too low for the boost */
  readonly boost: LiveStatusSeverity;
}

const getShieldSeverity = ({ shields, power }: VehicleStatus) => {
  if (shields === null) return LiveStatusSeverity.None;
  if (power !== null && !power.shields) return LiveStatusSeverity.Low;
  return getShipRatioSeverity(shields.total);
};

export const getShipValueSeverities = (
  vehicle: VehicleStatus,
): ShipValueSeverities => ({
  hullHealth:
    vehicle.hull_health === null
      ? LiveStatusSeverity.None
      : getShipRatioSeverity(vehicle.hull_health),
  shields: getShieldSeverity(vehicle),
  hydrogenFuel: getFuelSeverity(vehicle.hydrogen_fuel),
  quantumFuel: getFuelSeverity(vehicle.quantum_fuel),
  boost: vehicle.boost.is_critical
    ? LiveStatusSeverity.High
    : LiveStatusSeverity.None,
});

/**
 * The severity of the ship icon: the worst of the hull, of the shields, and
 * of the countermeasures. Only the hull makes it orange or red. Weak, empty
 * or unpowered shields make it yellow, and the countermeasures when one kind
 * is used up. A seat without countermeasures (for example a turret) has only
 * the hull and the shields. The fuel has no effect.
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

/** The shard and the server. Null: without the debug info of the game. */
export const getServerActivity = (debugInfo: GameDebugInfo | null) => ({
  shard: debugInfo?.shard ?? null,
  // The mapping gives 0 when the game does not tell the value
  serverFramesPerSecond:
    debugInfo && debugInfo.server_frames_per_second > 0
      ? debugInfo.server_frames_per_second
      : null,
});

/** The statuses of a state without a value */
export type StatusWithoutValue = Extract<
  CurrentStateView<CapabilityId.PlayerStatus>,
  { readonly state: null }
>["status"];

/**
 * A part of the lineup status with the status of its state, for example the
 * vitals for the person or the vehicle for the ship
 */
export type LineupStatusPartView<Part> =
  | { readonly status: StatusWithoutValue; readonly value: null }
  | {
      readonly status: CurrentStateStatus.Stale | CurrentStateStatus.Current;
      readonly value: Part;
    };

/** The states of one citizen, as the consumer client gives them */
export interface LineupStateViews {
  readonly playerStatus: CurrentStateView<CapabilityId.PlayerStatus>;
  readonly location: CurrentStateView<CapabilityId.Location>;
  readonly gameSession: CurrentStateView<CapabilityId.GameSession>;
}

export interface LineupStatus {
  readonly vitals: LineupStatusPartView<PlayerVitals>;
  readonly vehicle: LineupStatusPartView<VehicleStatus>;
  readonly location: LineupStatusPartView<LocationValue>;
  /** Null without a `player_status` */
  readonly lifeState: LifeState | null;
  readonly contract: TrackedContract | null;
  /** The name of the game, for example `pub_euw1b_9873572_100` */
  readonly shard: string | null;
  /** Of the server to which the game of the citizen is connected */
  readonly serverFramesPerSecond: number | null;
  /**
   * A raw value (see `GameSessionState`), only in the main menu and in a
   * loading screen. Else null.
   */
  readonly sessionStateOutsideOfUniverse: number | null;
}

const NO_VALUE = { status: CurrentStateStatus.NoValue, value: null } as const;

const getPartView = <Part>(
  status: CurrentStateStatus.Stale | CurrentStateStatus.Current,
  value: Part | null,
): LineupStatusPartView<Part> =>
  value === null ? NO_VALUE : { status, value };

const getPlayerParts = (
  view: CurrentStateView<CapabilityId.PlayerStatus>,
): Pick<LineupStatus, "vitals" | "vehicle" | "lifeState" | "contract"> => {
  if (view.state === null) {
    const partView = { status: view.status, value: null };
    return {
      vitals: partView,
      vehicle: partView,
      lifeState: null,
      contract: null,
    };
  }

  const { vitals, vehicle, last_life_event, tracked_contract } =
    view.state.value;
  return {
    vitals: getPartView(view.status, vitals),
    vehicle: getPartView(view.status, vehicle),
    lifeState: getLifeState(last_life_event),
    contract: tracked_contract,
  };
};

/**
 * The parts of the lineup status of one citizen. An empty part shows like a
 * state without a value: the game gives no vitals, or the player sits in no
 * powered vehicle. In the main menu and in a loading screen, the last values
 * of the universe are not stale yet, but no longer correct: the parts have no
 * value then.
 */
export const getLineupStatus = ({
  playerStatus,
  location,
  gameSession,
}: LineupStateViews): LineupStatus => {
  const sessionState =
    gameSession.status === CurrentStateStatus.Current
      ? gameSession.state.value.state
      : null;

  if (isOutsideOfUniverse(sessionState))
    return {
      vitals: NO_VALUE,
      vehicle: NO_VALUE,
      location: NO_VALUE,
      lifeState: null,
      contract: null,
      ...getServerActivity(null),
      sessionStateOutsideOfUniverse: sessionState,
    };

  return {
    ...getPlayerParts(playerStatus),
    location:
      location.state === null
        ? { status: location.status, value: null }
        : { status: location.status, value: location.state.value },
    ...getServerActivity(gameSession.state?.value.debug ?? null),
    sessionStateOutsideOfUniverse: null,
  };
};

type LineupStateView = LineupStateViews[keyof LineupStateViews];

/** A view with a value */
export type LineupStateViewWithValue = Extract<
  LineupStateView,
  { readonly receivedAt: Date }
>;

/** For the age of the lineup status. Null when no state has a value. */
export const getNewestStateView = ({
  playerStatus,
  location,
  gameSession,
}: LineupStateViews) =>
  [playerStatus, location, gameSession].reduce<LineupStateViewWithValue | null>(
    (newest, view) =>
      view.state !== null &&
      (newest === null || view.receivedAt > newest.receivedAt)
        ? view
        : newest,
    null,
  );
