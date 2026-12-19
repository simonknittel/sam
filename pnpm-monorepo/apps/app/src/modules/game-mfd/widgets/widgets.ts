import { CapabilityId, DashboardWidgetType } from "@sam-monorepo/domain";
import { ActionWidget } from "./ActionWidget";
import { BoostWidget } from "./BoostWidget";
import { CompassWidget } from "./CompassWidget";
import { ConfigurationWidget } from "./ConfigurationWidget";
import { ContractWidget } from "./ContractWidget";
import {
  DoorsAndLightsWidget,
  FlightAssistsWidget,
  ModesWidget,
} from "./controlPanelWidgets";
import { CountermeasuresWidget } from "./CountermeasuresWidget";
import { CrimeStatWidget } from "./CrimeStatWidget";
import { EnvironmentWidget } from "./EnvironmentWidget";
import { FlightInstrumentsWidget } from "./FlightInstrumentsWidget";
import { FuelWidget } from "./FuelWidget";
import { GameWidget } from "./GameWidget";
import { GaugeWidget } from "./GaugeWidget";
import { GMeterWidget } from "./GMeterWidget";
import { LocationWidget } from "./LocationWidget";
import { PageSwitcherWidget } from "./PageSwitcherWidget";
import { PowerWidget } from "./PowerWidget";
import { QuantumTravelWidget } from "./quantum-travel/QuantumTravelWidget";
import { ShieldsAndHullWidget } from "./shields-and-hull/ShieldsAndHullWidget";
import { ShipDataWidget } from "./ShipDataWidget";
import { defineVehicleWidget } from "./defineVehicleWidget";
import { defineVitalsWidget } from "./defineVitalsWidget";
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
  [DashboardWidgetType.ShieldsAndHull]: defineVehicleWidget(
    "SHIELDS AND HULL",
    ShieldsAndHullWidget,
  ),
  [DashboardWidgetType.Power]: defineVehicleWidget("POWER", PowerWidget),
  [DashboardWidgetType.Fuel]: defineVehicleWidget("FUEL", FuelWidget),
  [DashboardWidgetType.Boost]: defineVehicleWidget("BOOST", BoostWidget),
  [DashboardWidgetType.FlightInstruments]: defineVehicleWidget(
    null,
    FlightInstrumentsWidget,
  ),
  [DashboardWidgetType.Compass]: defineVehicleWidget(null, CompassWidget),
  [DashboardWidgetType.GMeter]: defineVehicleWidget("G-FORCE", GMeterWidget),
  [DashboardWidgetType.WarningPanel]: defineVehicleWidget(
    "WARNINGS",
    WarningPanelWidget,
  ),
  [DashboardWidgetType.Configuration]: defineWidget(ConfigurationWidget),
  [DashboardWidgetType.DoorsAndLights]: defineVehicleWidget(
    "DOORS AND LIGHTS",
    DoorsAndLightsWidget,
  ),
  [DashboardWidgetType.FlightAssists]: defineVehicleWidget(
    "FLIGHT ASSISTS",
    FlightAssistsWidget,
  ),
  [DashboardWidgetType.Weapons]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    title: "WEAPONS",
    select: ({ value }) => value.weapons,
    emptyText: "NO WEAPONS",
    Component: WeaponsWidget,
  }),
  [DashboardWidgetType.Countermeasures]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    title: "COUNTERMEASURES",
    select: ({ value }) => value.vehicle?.countermeasures ?? null,
    emptyText: "NO COUNTERMEASURES",
    Component: CountermeasuresWidget,
  }),
  [DashboardWidgetType.Modes]: defineWidget(ModesWidget),
  [DashboardWidgetType.QuantumTravel]: defineVehicleWidget(
    "QUANTUM TRAVEL",
    QuantumTravelWidget,
  ),
  [DashboardWidgetType.ShipData]: defineVehicleWidget(null, ShipDataWidget),

  [DashboardWidgetType.Vitals]: defineVitalsWidget("VITALS", VitalsWidget),
  [DashboardWidgetType.Environment]: defineVitalsWidget(
    "ENVIRONMENT",
    EnvironmentWidget,
  ),
  [DashboardWidgetType.CrimeStat]: defineVitalsWidget(
    "CRIMESTAT",
    CrimeStatWidget,
  ),

  [DashboardWidgetType.Location]: defineStateWidget({
    capabilityId: CapabilityId.Location,
    title: "LOCATION",
    select: ({ value }) => value,
    emptyText: "NO LOCATION",
    Component: LocationWidget,
  }),
  [DashboardWidgetType.Contract]: defineStateWidget({
    capabilityId: CapabilityId.PlayerStatus,
    title: "CONTRACT",
    select: ({ value }) => value.tracked_contract,
    emptyText: "NO CONTRACT",
    Component: ContractWidget,
  }),
  [DashboardWidgetType.Wallet]: defineStateWidget({
    capabilityId: CapabilityId.WalletBalance,
    title: "WALLET",
    select: ({ value }) => value,
    emptyText: "NO BALANCE",
    Component: WalletWidget,
  }),
  [DashboardWidgetType.Game]: defineStateWidget({
    capabilityId: CapabilityId.GameSession,
    title: "SESSION",
    select: ({ value }) => value,
    emptyText: "NO SESSION",
    Component: GameWidget,
  }),

  [DashboardWidgetType.Gauge]: defineWidget(GaugeWidget),
  [DashboardWidgetType.Action]: defineWidget(ActionWidget),
  [DashboardWidgetType.PageSwitcher]: defineWidget(PageSwitcherWidget),
};
