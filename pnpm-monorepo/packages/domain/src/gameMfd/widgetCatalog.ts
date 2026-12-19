import {
  CapabilityId,
  type StateCapabilityId,
} from "../remoteControlProgram/catalog.js";

/**
 * The types of the widgets of the Game MFD. The values are immutable data,
 * like the audit event types: the stored dashboards contain them. Never
 * change or reuse a value.
 */
export enum DashboardWidgetType {
  ShieldsAndHull = "shields_and_hull",
  Power = "power",
  Fuel = "fuel",
  Boost = "boost",
  FlightInstruments = "flight_instruments",
  Compass = "compass",
  GMeter = "g_meter",
  WarningPanel = "warning_panel",
  /** The landing gear, the VTOL and the transformation */
  Configuration = "configuration",
  DoorsAndLights = "doors_and_lights",
  FlightAssists = "flight_assists",
  Weapons = "weapons",
  Countermeasures = "countermeasures",
  /** The master mode and the operator mode */
  Modes = "modes",
  QuantumTravel = "quantum_travel",
  ShipData = "ship_data",
  Vitals = "vitals",
  Environment = "environment",
  CrimeStat = "crime_stat",
  Location = "location",
  Contract = "contract",
  Wallet = "wallet",
  Game = "game",
  /** One selected value (see `GaugeFieldId`) */
  Gauge = "gauge",
  /** One selected action of the game (see `GAME_ACTIONS`) */
  Action = "action",
  PageSwitcher = "page_switcher",
}

/** In cells of the grid of a page */
export interface DashboardWidgetSize {
  readonly width: number;
  readonly height: number;
}

export interface DashboardWidgetSizes {
  readonly minimum: DashboardWidgetSize;
  /** The size of a new widget */
  readonly default: DashboardWidgetSize;
  readonly maximum: DashboardWidgetSize;
}

const createSizes = (
  minimum: readonly [width: number, height: number],
  defaultSize: readonly [width: number, height: number],
  maximum: readonly [width: number, height: number],
): DashboardWidgetSizes => ({
  minimum: { width: minimum[0], height: minimum[1] },
  default: { width: defaultSize[0], height: defaultSize[1] },
  maximum: { width: maximum[0], height: maximum[1] },
});

/**
 * The default sizes are the sizes of the approved design. The minimum and the
 * maximum sizes can still change: a stored widget stays when its size is no
 * longer allowed (see `isDashboardWidgetAllowed()`).
 */
export const DASHBOARD_WIDGET_SIZES: Readonly<
  Record<DashboardWidgetType, DashboardWidgetSizes>
> = {
  [DashboardWidgetType.ShieldsAndHull]: createSizes([4, 4], [6, 5], [12, 12]),
  [DashboardWidgetType.Power]: createSizes([2, 2], [4, 3], [8, 6]),
  [DashboardWidgetType.Fuel]: createSizes([2, 1], [4, 2], [8, 6]),
  [DashboardWidgetType.Boost]: createSizes([2, 1], [2, 2], [8, 6]),
  [DashboardWidgetType.FlightInstruments]: createSizes([3, 2], [4, 3], [12, 8]),
  [DashboardWidgetType.Compass]: createSizes([4, 1], [8, 1], [24, 3]),
  [DashboardWidgetType.GMeter]: createSizes([1, 1], [2, 2], [6, 6]),
  [DashboardWidgetType.WarningPanel]: createSizes([2, 2], [4, 2], [12, 6]),
  [DashboardWidgetType.Configuration]: createSizes([2, 1], [2, 2], [8, 4]),
  [DashboardWidgetType.DoorsAndLights]: createSizes([2, 1], [4, 2], [8, 4]),
  [DashboardWidgetType.FlightAssists]: createSizes([3, 2], [4, 2], [12, 8]),
  [DashboardWidgetType.Weapons]: createSizes([3, 2], [4, 3], [12, 8]),
  [DashboardWidgetType.Countermeasures]: createSizes([1, 1], [2, 2], [6, 4]),
  [DashboardWidgetType.Modes]: createSizes([2, 1], [4, 1], [12, 4]),
  [DashboardWidgetType.QuantumTravel]: createSizes([3, 2], [4, 3], [12, 8]),
  [DashboardWidgetType.ShipData]: createSizes([2, 1], [4, 1], [12, 4]),
  [DashboardWidgetType.Vitals]: createSizes([3, 3], [5, 5], [12, 12]),
  [DashboardWidgetType.Environment]: createSizes([2, 2], [4, 3], [12, 6]),
  [DashboardWidgetType.CrimeStat]: createSizes([2, 1], [3, 1], [8, 4]),
  [DashboardWidgetType.Location]: createSizes([2, 1], [4, 2], [12, 4]),
  [DashboardWidgetType.Contract]: createSizes([2, 2], [3, 3], [12, 6]),
  [DashboardWidgetType.Wallet]: createSizes([2, 1], [3, 1], [8, 4]),
  [DashboardWidgetType.Game]: createSizes([3, 1], [5, 1], [12, 6]),
  [DashboardWidgetType.Gauge]: createSizes([1, 1], [2, 1], [12, 8]),
  [DashboardWidgetType.Action]: createSizes([1, 1], [1, 1], [8, 8]),
  [DashboardWidgetType.PageSwitcher]: createSizes([1, 1], [4, 1], [24, 16]),
};

/**
 * The states that a widget of the type shows. A gauge shows the state of its
 * field (see `listDashboardCapabilityIds()`).
 */
export const DASHBOARD_WIDGET_CAPABILITY_IDS: Readonly<
  Record<
    Exclude<DashboardWidgetType, DashboardWidgetType.Gauge>,
    readonly StateCapabilityId[]
  >
> = {
  [DashboardWidgetType.ShieldsAndHull]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Power]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Fuel]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Boost]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.FlightInstruments]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Compass]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.GMeter]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.WarningPanel]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Configuration]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.DoorsAndLights]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.FlightAssists]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Weapons]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Countermeasures]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Modes]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.QuantumTravel]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.ShipData]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Vitals]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Environment]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.CrimeStat]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Location]: [CapabilityId.Location],
  [DashboardWidgetType.Contract]: [CapabilityId.PlayerStatus],
  [DashboardWidgetType.Wallet]: [CapabilityId.WalletBalance],
  [DashboardWidgetType.Game]: [CapabilityId.GameSession],
  [DashboardWidgetType.Action]: [],
  [DashboardWidgetType.PageSwitcher]: [],
};

/**
 * The types that show a state and also control it. Only these types have the
 * setting "display only".
 */
export const CONTROL_DASHBOARD_WIDGET_TYPES = [
  DashboardWidgetType.ShieldsAndHull,
  DashboardWidgetType.Power,
  DashboardWidgetType.GMeter,
  DashboardWidgetType.Configuration,
  DashboardWidgetType.DoorsAndLights,
  DashboardWidgetType.FlightAssists,
  DashboardWidgetType.Weapons,
  DashboardWidgetType.Modes,
  DashboardWidgetType.QuantumTravel,
] as const satisfies readonly DashboardWidgetType[];

/** The types that only show a state and have no settings of their own */
export const DISPLAY_DASHBOARD_WIDGET_TYPES = [
  DashboardWidgetType.Fuel,
  DashboardWidgetType.Boost,
  DashboardWidgetType.FlightInstruments,
  DashboardWidgetType.Compass,
  DashboardWidgetType.WarningPanel,
  DashboardWidgetType.Countermeasures,
  DashboardWidgetType.ShipData,
  DashboardWidgetType.Vitals,
  DashboardWidgetType.Environment,
  DashboardWidgetType.CrimeStat,
  DashboardWidgetType.Location,
  DashboardWidgetType.Contract,
  DashboardWidgetType.Wallet,
  DashboardWidgetType.Game,
] as const satisfies readonly DashboardWidgetType[];
