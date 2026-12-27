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
  /** The master mode */
  Modes = "modes",
  OperatorModes = "operator_modes",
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
  /** Selected values and actions for each citizen of a list */
  Group = "group",
}

export enum DashboardWidgetGroup {
  Ship = "ship",
  Player = "player",
  Session = "session",
  General = "general",
}

/**
 * The settings of a widget besides its position and its label. Each kind has
 * its own schema in `dashboardDocument.ts`.
 */
export enum DashboardWidgetSettings {
  /** The widget only shows a state */
  None = "none",
  /** The widget also controls its state, and has the setting "display only" */
  Control = "control",
  Gauge = "gauge",
  Action = "action",
  PageSwitcher = "page_switcher",
  Group = "group",
}

/** In cells of the grid of a page */
export interface DashboardWidgetSize {
  readonly width: number;
  readonly height: number;
}

export interface DashboardWidgetSizes {
  readonly minimum: DashboardWidgetSize;
  /**
   * The size of a new widget. The app arranges the content for it and scales
   * it to each other size, thus a widget has the same content in each size.
   */
  readonly default: DashboardWidgetSize;
  readonly maximum: DashboardWidgetSize;
}

export interface DashboardWidgetDefinition {
  /** English, like the terms of the game. The title without an own label. */
  readonly name: string;
  readonly description: string;
  readonly group: DashboardWidgetGroup;
  /**
   * The minimum and the maximum size can change: a stored widget stays when
   * its size is no longer allowed (see `isDashboardWidgetAllowed()`).
   */
  readonly sizes: DashboardWidgetSizes;
  /**
   * The states that the widget shows. A gauge and a group widget show the
   * states of their settings (see `listDashboardCapabilityIds()`).
   */
  readonly capabilityIds: readonly StateCapabilityId[];
  readonly settings: DashboardWidgetSettings;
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
 * One definition for each type of widget. The schema of the document, the
 * states to watch, the editor of the app and the MCP server use it, thus a
 * new type needs one entry here and its component in the app (see
 * `docs/architecture/game-mfd.md`).
 */
export const DASHBOARD_WIDGETS = {
  [DashboardWidgetType.ShieldsAndHull]: {
    name: "SHIELDS AND HULL",
    description: "The ship from above with each shield face and the hull",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([4, 4], [6, 5], [12, 12]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.Power]: {
    name: "POWER",
    description:
      "The power of the main systems, as switches, and of the support systems",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 2], [4, 3], [8, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.Fuel]: {
    name: "FUEL",
    description: "The hydrogen and the quantum fuel",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([3, 2], [4, 2], [8, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Boost]: {
    name: "BOOST",
    description: "The reserves, the output and the phase of the boost",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 2], [2, 2], [8, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.FlightInstruments]: {
    name: "FLIGHT",
    description: "The speed, the vertical speed and the altitudes",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([3, 2], [4, 3], [12, 8]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Compass]: {
    name: "COMPASS",
    description: "The heading as a tape",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([4, 1], [8, 1], [24, 3]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.GMeter]: {
    name: "G-FORCE",
    description: "The G-force with its peak, and the reset of the peak",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 2], [2, 2], [6, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.WarningPanel]: {
    name: "WARNINGS",
    description: "The 10 warning lamps of the ship",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 2], [4, 2], [12, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Configuration]: {
    name: "CONFIGURATION",
    description: "The landing gear, the VTOL and the transformation",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 1], [2, 2], [8, 4]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.DoorsAndLights]: {
    name: "DOORS AND LIGHTS",
    description:
      "The doors, their locks, the lights and the light amplification",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 2], [4, 2], [8, 4]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.FlightAssists]: {
    name: "FLIGHT ASSISTS",
    description:
      "The settings of the flight control, for example G-Safe and ESP, and the VTOL",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([3, 2], [4, 3], [12, 8]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.Weapons]: {
    name: "WEAPONS",
    description: "The weapons of the seat and their settings",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([3, 2], [4, 4], [12, 8]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.Countermeasures]: {
    name: "COUNTERMEASURES",
    description: "The decoys and the noise that are left",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 2], [2, 2], [6, 4]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Modes]: {
    name: "MASTER MODE",
    description: "The master mode: SCM or NAV",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 1], [4, 1], [12, 4]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.OperatorModes]: {
    name: "OPERATOR MODE",
    description: "The operator mode, for example guns, scanning or mining",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([2, 1], [4, 2], [12, 8]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.QuantumTravel]: {
    name: "QUANTUM TRAVEL",
    description:
      "The phase, the destination and the progress of the quantum travel",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([3, 3], [4, 3], [12, 8]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Control,
  },
  [DashboardWidgetType.ShipData]: {
    name: "SHIP",
    description: "The name and the manufacturer of the ship",
    group: DashboardWidgetGroup.Ship,
    sizes: createSizes([3, 1], [4, 1], [12, 4]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Vitals]: {
    name: "VITALS",
    description:
      "The health, oxygen, hunger, thirst, pulse and body temperature",
    group: DashboardWidgetGroup.Player,
    sizes: createSizes([3, 3], [5, 5], [12, 12]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Environment]: {
    name: "ENVIRONMENT",
    description:
      "The outside temperature, pressure, gravity, radiation and air",
    group: DashboardWidgetGroup.Player,
    sizes: createSizes([3, 3], [4, 3], [12, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.CrimeStat]: {
    name: "CRIMESTAT",
    description: "The CrimeStat from 0 to 5",
    group: DashboardWidgetGroup.Player,
    sizes: createSizes([2, 1], [3, 1], [8, 4]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Location]: {
    name: "LOCATION",
    description: "The location, the jurisdiction and the armistice zone",
    group: DashboardWidgetGroup.Session,
    sizes: createSizes([2, 1], [4, 2], [12, 4]),
    capabilityIds: [CapabilityId.Location],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Contract]: {
    name: "CONTRACT",
    description: "The tracked contract with its objective and its progress",
    group: DashboardWidgetGroup.Session,
    sizes: createSizes([2, 2], [3, 3], [12, 6]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Wallet]: {
    name: "WALLET",
    description: "The balance in aUEC",
    group: DashboardWidgetGroup.Session,
    sizes: createSizes([2, 1], [3, 1], [8, 4]),
    capabilityIds: [CapabilityId.WalletBalance],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Game]: {
    name: "SESSION",
    description:
      "The frame rates, the ping, the shard and the state of the game",
    group: DashboardWidgetGroup.Session,
    sizes: createSizes([3, 1], [5, 1], [12, 6]),
    capabilityIds: [CapabilityId.GameSession],
    settings: DashboardWidgetSettings.None,
  },
  [DashboardWidgetType.Gauge]: {
    name: "GAUGE",
    description:
      "One selected value as a number, a bar, a ring, a lamp or a text",
    group: DashboardWidgetGroup.General,
    sizes: createSizes([1, 1], [2, 1], [12, 8]),
    capabilityIds: [],
    settings: DashboardWidgetSettings.Gauge,
  },
  [DashboardWidgetType.Action]: {
    name: "ACTION",
    description: "A key for one selected action of the game",
    group: DashboardWidgetGroup.General,
    sizes: createSizes([1, 1], [1, 1], [8, 8]),
    capabilityIds: [CapabilityId.PlayerStatus],
    settings: DashboardWidgetSettings.Action,
  },
  [DashboardWidgetType.PageSwitcher]: {
    name: "PAGES",
    description:
      "Tabs for selected pages, and the switch of the automatic switching",
    group: DashboardWidgetGroup.General,
    sizes: createSizes([1, 1], [4, 1], [24, 16]),
    capabilityIds: [],
    settings: DashboardWidgetSettings.PageSwitcher,
  },
  [DashboardWidgetType.Group]: {
    name: "GROUP",
    description:
      "Selected values and actions for each citizen who shares with the viewer",
    group: DashboardWidgetGroup.General,
    sizes: createSizes([2, 2], [6, 4], [24, 16]),
    capabilityIds: [],
    settings: DashboardWidgetSettings.Group,
  },
} as const satisfies Readonly<
  Record<DashboardWidgetType, DashboardWidgetDefinition>
>;

export type DashboardWidgetTypeWithSettings<
  Settings extends DashboardWidgetSettings,
> = {
  [
    Type in DashboardWidgetType
  ]: (typeof DASHBOARD_WIDGETS)[Type]["settings"] extends Settings
    ? Type
    : never;
}[DashboardWidgetType];

/** The types that show the state (see `capabilityIds` of the catalog) */
export type DashboardWidgetTypeWithCapability<Id extends StateCapabilityId> = {
  [
    Type in DashboardWidgetType
  ]: Id extends (typeof DASHBOARD_WIDGETS)[Type]["capabilityIds"][number]
    ? Type
    : never;
}[DashboardWidgetType];

export const listDashboardWidgetTypes = <
  Settings extends DashboardWidgetSettings,
>(
  settings: Settings,
) =>
  Object.values(DashboardWidgetType).filter(
    (type): type is DashboardWidgetTypeWithSettings<Settings> =>
      DASHBOARD_WIDGETS[type].settings === settings,
  );
