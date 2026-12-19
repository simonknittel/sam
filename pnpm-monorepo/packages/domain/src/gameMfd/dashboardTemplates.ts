import type { GameActionName } from "../remoteControlProgram/gameActions.js";
import {
  DASHBOARD_DOCUMENT_VERSION,
  type DashboardDocument,
  type DashboardPage,
  type DashboardWidget,
} from "./dashboardDocument.js";
import { DashboardSituation } from "./dashboardSituations.js";
import { GaugeDisplay, GaugeFieldId } from "./gaugeFields.js";
import {
  DASHBOARD_WIDGETS,
  DashboardWidgetSettings,
  DashboardWidgetType,
} from "./widgetCatalog.js";

/**
 * The start of a new dashboard. A template is only a document: a change of it
 * does not change the dashboards that a user made from it.
 */
export enum DashboardTemplateId {
  Pilot = "pilot",
  Combat = "combat",
  OnFoot = "on_foot",
  Industry = "industry",
  Phone = "phone",
  Empty = "empty",
}

type Position = readonly [x: number, y: number, width: number, height: number];

/** A widget without the parts that need an id */
type TemplateWidget = (
  createId: () => string,
  pageIds: readonly string[],
) => DashboardWidget;

interface TemplatePage extends Pick<
  DashboardPage,
  "name" | "columns" | "rows" | "situations"
> {
  readonly widgets: readonly TemplateWidget[];
}

export interface DashboardTemplate {
  readonly name: string;
  readonly description: string;
  readonly pages: readonly TemplatePage[];
}

const toBase = (
  createId: () => string,
  [x, y, width, height]: Position,
  label: string | null = null,
) => ({ id: createId(), x, y, width, height, label });

type StateWidgetType = {
  [
    Type in DashboardWidgetType
  ]: (typeof DASHBOARD_WIDGETS)[Type]["settings"] extends
    DashboardWidgetSettings.None | DashboardWidgetSettings.Control
    ? Type
    : never;
}[DashboardWidgetType];

const widget =
  (type: StateWidgetType, position: Position): TemplateWidget =>
  (createId) =>
    (DASHBOARD_WIDGETS[type].settings === DashboardWidgetSettings.Control
      ? { ...toBase(createId, position), type, is_display_only: false }
      : { ...toBase(createId, position), type }) as DashboardWidget;

const gauge =
  (
    field_id: GaugeFieldId,
    display: GaugeDisplay,
    position: Position,
  ): TemplateWidget =>
  (createId) => ({
    ...toBase(createId, position),
    type: DashboardWidgetType.Gauge,
    field_id,
    display,
  });

const action =
  (
    action_name: GameActionName,
    position: Position,
    hold_milliseconds: number | null = null,
  ): TemplateWidget =>
  (createId) => ({
    ...toBase(createId, position),
    type: DashboardWidgetType.Action,
    action_name,
    hold_milliseconds,
  });

/** Actions next to each other, each in one cell */
const actionRow = (
  actionNames: readonly GameActionName[],
  x: number,
  y: number,
) => actionNames.map((name, index) => action(name, [x + index, y, 1, 1]));

/** Tabs for all pages of the template */
const tabs =
  (position: Position): TemplateWidget =>
  (createId, pageIds) => ({
    ...toBase(createId, position),
    type: DashboardWidgetType.PageSwitcher,
    page_ids: [...pageIds],
  });

const FLIGHT_PAGE: TemplatePage = {
  name: "FLIGHT",
  columns: 16,
  rows: 9,
  situations: [DashboardSituation.PilotSeat, DashboardSituation.CrewSeat],
  widgets: [
    tabs([0, 0, 4, 1]),
    widget(DashboardWidgetType.Compass, [4, 0, 8, 1]),
    widget(DashboardWidgetType.ShipData, [12, 0, 4, 1]),

    widget(DashboardWidgetType.FlightInstruments, [0, 1, 4, 3]),
    widget(DashboardWidgetType.Boost, [0, 4, 2, 2]),
    widget(DashboardWidgetType.GMeter, [2, 4, 2, 2]),
    widget(DashboardWidgetType.ShieldsAndHull, [4, 1, 7, 5]),
    action("v_lights", [11, 1, 1, 1]),
    action("v_toggle_all_doors", [11, 2, 1, 1]),
    action("v_light_amplification_toggle", [11, 3, 1, 1]),
    action("v_invoke_ping", [11, 4, 1, 1]),
    action("v_atc_request", [11, 5, 1, 1]),
    widget(DashboardWidgetType.QuantumTravel, [12, 1, 4, 3]),
    widget(DashboardWidgetType.Fuel, [12, 4, 4, 2]),

    widget(DashboardWidgetType.Power, [0, 6, 4, 3]),
    widget(DashboardWidgetType.WarningPanel, [4, 6, 4, 2]),
    widget(DashboardWidgetType.FlightAssists, [8, 6, 4, 2]),
    widget(DashboardWidgetType.Configuration, [12, 6, 2, 2]),
    widget(DashboardWidgetType.Countermeasures, [14, 6, 2, 2]),
    widget(DashboardWidgetType.Modes, [4, 8, 4, 1]),
    ...actionRow(
      ["v_flightready", "v_target_hail", "v_starmap", "v_lock_all_doors"],
      8,
      8,
    ),
    action("v_eject", [12, 8, 2, 1]),
    action("v_self_destruct", [14, 8, 2, 1]),
  ],
};

const ON_FOOT_PAGE: TemplatePage = {
  name: "ON FOOT",
  columns: 12,
  rows: 7,
  situations: [DashboardSituation.OnFoot, DashboardSituation.Eva],
  widgets: [
    tabs([0, 0, 5, 1]),
    widget(DashboardWidgetType.Vitals, [0, 1, 5, 5]),
    widget(DashboardWidgetType.Game, [0, 6, 5, 1]),
    widget(DashboardWidgetType.Location, [5, 0, 4, 2]),
    widget(DashboardWidgetType.Environment, [5, 2, 4, 3]),
    widget(DashboardWidgetType.Wallet, [9, 0, 3, 1]),
    widget(DashboardWidgetType.CrimeStat, [9, 1, 3, 1]),
    widget(DashboardWidgetType.Contract, [9, 2, 3, 3]),
    ...actionRow(
      [
        "toggle_flashlight",
        "visor_wipe",
        "mobiglas",
        "v_starmap",
        "pc_pit_inventory",
        "emote_sit",
        "foip_cyclechannel",
      ],
      5,
      5,
    ),
    ...actionRow(
      [
        "emote_wave",
        "emote_salute",
        "emote_come",
        "emote_wait",
        "emote_point",
        "emote_cheer",
        "emote_dance",
      ],
      5,
      6,
    ),
  ],
};

const COMBAT_PAGE: TemplatePage = {
  name: "COMBAT",
  columns: 16,
  rows: 9,
  situations: [DashboardSituation.GunnerSeat],
  widgets: [
    tabs([0, 0, 4, 1]),
    widget(DashboardWidgetType.WarningPanel, [4, 0, 8, 2]),
    widget(DashboardWidgetType.Modes, [12, 0, 4, 1]),

    widget(DashboardWidgetType.Weapons, [0, 1, 4, 5]),
    widget(DashboardWidgetType.ShieldsAndHull, [4, 2, 8, 6]),
    widget(DashboardWidgetType.FlightInstruments, [12, 1, 4, 3]),
    widget(DashboardWidgetType.Boost, [12, 4, 2, 2]),
    widget(DashboardWidgetType.GMeter, [14, 4, 2, 2]),

    widget(DashboardWidgetType.Power, [0, 6, 4, 3]),
    ...actionRow(
      [
        "v_weapon_gimbals_state_toggle",
        "v_weapon_staggered_fire_toggle",
        "v_ifcs_vector_decoupling_toggle",
        "v_ifcs_toggle_gforce_safety",
        "v_ifcs_toggle_esp",
        "v_invoke_ping",
        "v_target_hail",
        "v_lights",
      ],
      4,
      8,
    ),
    widget(DashboardWidgetType.Countermeasures, [12, 6, 2, 2]),
    widget(DashboardWidgetType.Configuration, [14, 6, 2, 2]),
    action("v_eject", [12, 8, 2, 1]),
    action("v_self_destruct", [14, 8, 2, 1]),
  ],
};

const MINING_PAGE: TemplatePage = {
  name: "MINING",
  columns: 12,
  rows: 7,
  situations: [DashboardSituation.Mining, DashboardSituation.Scanning],
  widgets: [
    tabs([0, 0, 4, 1]),
    widget(DashboardWidgetType.Compass, [4, 0, 8, 1]),
    widget(DashboardWidgetType.FlightInstruments, [0, 1, 4, 3]),
    widget(DashboardWidgetType.ShieldsAndHull, [4, 1, 5, 4]),
    widget(DashboardWidgetType.Fuel, [9, 1, 3, 2]),
    widget(DashboardWidgetType.Contract, [9, 3, 3, 2]),
    widget(DashboardWidgetType.Power, [0, 4, 4, 3]),
    ...actionRow(
      [
        "v_set_mining_mode",
        "v_set_scan_mode",
        "v_set_flight_mode",
        "v_toggle_mining_laser_type",
        "v_mining_use_permanent_modifier",
        "v_invoke_ping",
        "v_lights",
        "v_atc_request",
      ],
      4,
      5,
    ),
    ...actionRow(
      [
        "v_mining_use_consumable1",
        "v_mining_use_consumable2",
        "v_mining_use_consumable3",
        "v_dec_scan_focus_level",
        "v_inc_scan_focus_level",
      ],
      4,
      6,
    ),
    widget(DashboardWidgetType.Wallet, [9, 6, 2, 1]),
    action("v_jettison_volatile_cargo", [11, 6, 1, 1]),
  ],
};

const SALVAGE_PAGE: TemplatePage = {
  name: "SALVAGE",
  columns: 12,
  rows: 7,
  situations: [DashboardSituation.Salvage],
  widgets: [
    tabs([0, 0, 4, 1]),
    widget(DashboardWidgetType.Compass, [4, 0, 8, 1]),
    widget(DashboardWidgetType.FlightInstruments, [0, 1, 4, 3]),
    widget(DashboardWidgetType.ShieldsAndHull, [4, 1, 5, 4]),
    widget(DashboardWidgetType.Fuel, [9, 1, 3, 2]),
    widget(DashboardWidgetType.Contract, [9, 3, 3, 2]),
    widget(DashboardWidgetType.Power, [0, 4, 4, 3]),
    ...actionRow(
      [
        "v_set_salvage_mode",
        "v_salvage_focus_all_heads",
        "v_salvage_focus_left",
        "v_salvage_focus_right",
        "v_salvage_focus_fracture",
        "v_salvage_focus_disintegrate",
        "v_salvage_reset_gimbal",
        "v_lights",
      ],
      4,
      5,
    ),
    ...actionRow(
      [
        "v_salvage_decrease_beam_spacing",
        "v_salvage_increase_beam_spacing",
        "v_salvage_toggle_beam_spacing_axis",
        "v_salvage_cycle_modifiers_focused",
        "v_set_flight_mode",
        "v_invoke_ping",
      ],
      4,
      6,
    ),
    widget(DashboardWidgetType.Wallet, [10, 6, 2, 1]),
  ],
};

const PHONE_SHIP_PAGE: TemplatePage = {
  name: "SHIP",
  columns: 4,
  rows: 8,
  situations: [DashboardSituation.PilotSeat],
  widgets: [
    tabs([0, 0, 4, 1]),
    widget(DashboardWidgetType.ShieldsAndHull, [0, 1, 4, 4]),
    gauge(GaugeFieldId.Speed, GaugeDisplay.Number, [0, 5, 2, 1]),
    gauge(GaugeFieldId.HydrogenFuel, GaugeDisplay.Ring, [2, 5, 1, 1]),
    gauge(GaugeFieldId.WarningMissile, GaugeDisplay.Lamp, [3, 5, 1, 1]),
    widget(DashboardWidgetType.Boost, [0, 6, 2, 2]),
    action("v_toggle_landing_system", [2, 6, 1, 1]),
    action("v_lights", [3, 6, 1, 1]),
    action("v_atc_request", [2, 7, 1, 1]),
    action("v_eject", [3, 7, 1, 1]),
  ],
};

const PHONE_PLAYER_PAGE: TemplatePage = {
  name: "PLAYER",
  columns: 4,
  rows: 8,
  situations: [DashboardSituation.OnFoot, DashboardSituation.Eva],
  widgets: [
    tabs([0, 0, 4, 1]),
    widget(DashboardWidgetType.Vitals, [0, 1, 4, 4]),
    widget(DashboardWidgetType.Location, [0, 5, 4, 1]),
    widget(DashboardWidgetType.Wallet, [0, 6, 2, 1]),
    widget(DashboardWidgetType.CrimeStat, [2, 6, 2, 1]),
    ...actionRow(
      ["toggle_flashlight", "visor_wipe", "mobiglas", "emote_wave"],
      0,
      7,
    ),
  ],
};

export const DASHBOARD_TEMPLATES: Readonly<
  Record<DashboardTemplateId, DashboardTemplate>
> = {
  [DashboardTemplateId.Pilot]: {
    name: "Pilot",
    description:
      "A page for the flight and a page for the player on foot, 16 to 9",
    pages: [FLIGHT_PAGE, ON_FOOT_PAGE],
  },
  [DashboardTemplateId.Combat]: {
    name: "Combat",
    description: "The weapons, the shields and the warnings on one page",
    pages: [
      {
        ...COMBAT_PAGE,
        situations: [
          DashboardSituation.PilotSeat,
          DashboardSituation.GunnerSeat,
        ],
      },
      ON_FOOT_PAGE,
    ],
  },
  [DashboardTemplateId.OnFoot]: {
    name: "On foot",
    description: "The vitals, the surroundings and the emotes of the player",
    pages: [ON_FOOT_PAGE],
  },
  [DashboardTemplateId.Industry]: {
    name: "Mining and salvage",
    description: "A page for the flight, for mining and for salvage",
    pages: [FLIGHT_PAGE, MINING_PAGE, SALVAGE_PAGE],
  },
  [DashboardTemplateId.Phone]: {
    name: "Phone",
    description: "Two narrow pages for a phone next to the keyboard",
    pages: [PHONE_SHIP_PAGE, PHONE_PLAYER_PAGE],
  },
  [DashboardTemplateId.Empty]: {
    name: "Empty",
    description: "One page without widgets",
    pages: [
      { name: "PAGE 1", columns: 16, rows: 9, situations: [], widgets: [] },
    ],
  },
};

/** A new document with new ids, thus two dashboards share no id */
export const createDashboardTemplateDocument = (
  templateId: DashboardTemplateId,
  createId: () => string = () => crypto.randomUUID(),
): DashboardDocument => {
  const pages = DASHBOARD_TEMPLATES[templateId].pages.map((page) => ({
    ...page,
    id: createId(),
  }));
  const pageIds = pages.map(({ id }) => id);

  return {
    version: DASHBOARD_DOCUMENT_VERSION,
    pages: pages.map((page) => ({
      ...page,
      situations: [...page.situations],
      widgets: page.widgets.map((create) => create(createId, pageIds)),
    })),
  };
};
