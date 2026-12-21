import { CapabilityId, DashboardWidgetType } from "@sam-monorepo/domain";
import { ActionWidget } from "./ActionWidget";
import { BoostWidget } from "./BoostWidget";
import { CompassWidget } from "./CompassWidget";
import { ConfigurationWidget } from "./ConfigurationWidget";
import { ContractWidget } from "./ContractWidget";
import {
  DoorsAndLightsWidget,
  FlightAssistsWidget,
  MODES_DESIGN_SIZE,
  ModesWidget,
  OperatorModesWidget,
} from "./controlPanelWidgets";
import { CountermeasuresWidget } from "./CountermeasuresWidget";
import { CrimeStatWidget } from "./CrimeStatWidget";
import { defineVehicleWidget } from "./defineVehicleWidget";
import { defineVitalsWidget } from "./defineVitalsWidget";
import { EnvironmentWidget } from "./EnvironmentWidget";
import { FlightInstrumentsWidget } from "./FlightInstrumentsWidget";
import { FuelWidget } from "./FuelWidget";
import { GameWidget } from "./GameWidget";
import { GAUGE_DESIGN_SIZE, GaugeWidget } from "./GaugeWidget";
import { GMeterWidget } from "./GMeterWidget";
import { getGroupDesignSize } from "./group/groupLayout";
import { GroupWidget } from "./group/GroupWidget";
import { LocationWidget } from "./LocationWidget";
import {
  getPageSwitcherDesignSize,
  PageSwitcherWidget,
} from "./PageSwitcherWidget";
import { PowerWidget } from "./PowerWidget";
import {
  QuantumTravelWidget,
  type QuantumTravelData,
} from "./quantum-travel/QuantumTravelWidget";
import { ShieldsAndHullWidget } from "./shields-and-hull/ShieldsAndHullWidget";
import { ShipDataWidget } from "./ShipDataWidget";
import { VitalsWidget } from "./VitalsWidget";
import { WalletWidget } from "./WalletWidget";
import { WarningPanelWidget } from "./WarningPanelWidget";
import { WeaponsWidget } from "./weapons/WeaponsWidget";
import {
  defineStateWidget,
  defineWidget,
  type WidgetDefinition,
} from "./widgetDefinition";

/**
 * How the app shows each type of widget. `DASHBOARD_WIDGETS` of the domain
 * package has the sizes and the settings. See `docs/architecture/game-mfd.md`
 * for a new widget.
 */
export const WIDGETS: {
  readonly [Type in DashboardWidgetType]: WidgetDefinition<Type>;
} = {
  [DashboardWidgetType.ShieldsAndHull]:
    defineVehicleWidget(ShieldsAndHullWidget),
  [DashboardWidgetType.Power]: defineVehicleWidget(PowerWidget),
  [DashboardWidgetType.Fuel]: defineVehicleWidget(FuelWidget),
  [DashboardWidgetType.Boost]: defineVehicleWidget(BoostWidget),
  [DashboardWidgetType.FlightInstruments]: defineVehicleWidget(
    FlightInstrumentsWidget,
    { hasTitle: false },
  ),
  [DashboardWidgetType.Compass]: defineVehicleWidget(CompassWidget, {
    hasTitle: false,
  }),
  [DashboardWidgetType.GMeter]: defineVehicleWidget(GMeterWidget),
  [DashboardWidgetType.WarningPanel]: defineVehicleWidget(WarningPanelWidget),
  [DashboardWidgetType.Configuration]: defineWidget(ConfigurationWidget),
  [DashboardWidgetType.DoorsAndLights]:
    defineVehicleWidget(DoorsAndLightsWidget),
  [DashboardWidgetType.FlightAssists]: defineVehicleWidget(FlightAssistsWidget),
  [DashboardWidgetType.Weapons]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    select: ({ value }) => value.weapons,
    emptyText: "NO WEAPONS",
    Component: WeaponsWidget,
  }),
  [DashboardWidgetType.Countermeasures]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    select: ({ value }) => value.vehicle?.countermeasures ?? null,
    emptyText: "NO COUNTERMEASURES",
    Component: CountermeasuresWidget,
  }),
  [DashboardWidgetType.Modes]: defineWidget(
    ModesWidget,
    () => MODES_DESIGN_SIZE,
  ),
  [DashboardWidgetType.OperatorModes]: defineWidget(OperatorModesWidget),
  [DashboardWidgetType.QuantumTravel]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    select: ({ value: { vehicle } }): QuantumTravelData | null =>
      vehicle?.quantum_travel
        ? { travel: vehicle.quantum_travel, masterMode: vehicle.master_mode }
        : null,
    emptyText: "NO QUANTUM DRIVE",
    Component: QuantumTravelWidget,
  }),
  [DashboardWidgetType.ShipData]: defineVehicleWidget(ShipDataWidget, {
    hasTitle: false,
  }),

  [DashboardWidgetType.Vitals]: defineVitalsWidget(VitalsWidget),
  [DashboardWidgetType.Environment]: defineVitalsWidget(EnvironmentWidget),
  [DashboardWidgetType.CrimeStat]: defineVitalsWidget(CrimeStatWidget, {
    hasTitle: false,
  }),

  [DashboardWidgetType.Location]: defineStateWidget({
    capabilityId: CapabilityId.Location,
    select: ({ value }) => value,
    emptyText: "NO LOCATION",
    Component: LocationWidget,
  }),
  [DashboardWidgetType.Contract]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    select: ({ value }) => value.tracked_contract,
    emptyText: "NO CONTRACT",
    Component: ContractWidget,
  }),
  [DashboardWidgetType.Wallet]: defineStateWidget({
    capabilityId: CapabilityId.WalletBalance,
    select: ({ value }) => value,
    emptyText: "NO BALANCE",
    Component: WalletWidget,
  }),
  [DashboardWidgetType.Game]: defineStateWidget({
    capabilityId: CapabilityId.GameSession,
    hasTitle: false,
    select: ({ value }) => value,
    emptyText: "NO SESSION",
    Component: GameWidget,
  }),

  [DashboardWidgetType.Gauge]: defineWidget(
    GaugeWidget,
    () => GAUGE_DESIGN_SIZE,
  ),
  [DashboardWidgetType.Action]: defineWidget(ActionWidget),
  [DashboardWidgetType.PageSwitcher]: defineWidget(
    PageSwitcherWidget,
    getPageSwitcherDesignSize,
  ),
  [DashboardWidgetType.Group]: defineWidget(GroupWidget, ({ layout }) =>
    getGroupDesignSize(layout),
  ),
};
