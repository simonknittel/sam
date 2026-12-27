import {
  DashboardSituation,
  DashboardSpacing,
  DashboardWidgetGroup,
  DashboardWidgetType,
  GaugeDisplay,
} from "@sam-monorepo/domain";

export const WIDGET_GROUP_LABELS: Readonly<
  Record<DashboardWidgetGroup, string>
> = {
  [DashboardWidgetGroup.Ship]: "Schiff",
  [DashboardWidgetGroup.Player]: "Charakter",
  [DashboardWidgetGroup.Session]: "Spiel",
  [DashboardWidgetGroup.General]: "Frei belegbar",
};

export const WIDGET_DESCRIPTIONS: Readonly<
  Record<DashboardWidgetType, string>
> = {
  [DashboardWidgetType.ShieldsAndHull]:
    "Dein Schiff von oben, mit allen Schildseiten und der Hülle",
  [DashboardWidgetType.Power]: "Schalter für die Systeme deines Schiffs",
  [DashboardWidgetType.Fuel]: "Hydrogen und Quantum Fuel",
  [DashboardWidgetType.Boost]: "Wie viel Boost du noch hast",
  [DashboardWidgetType.FlightInstruments]:
    "Geschwindigkeit, Höhe und Steigrate",
  [DashboardWidgetType.Compass]: "Deine Flugrichtung",
  [DashboardWidgetType.GMeter]: "Aktuelle G-Kraft und Höchstwert",
  [DashboardWidgetType.WarningPanel]: "Warnlampen deines Schiffs",
  [DashboardWidgetType.Configuration]: "Fahrwerk, VTOL und Umbau des Schiffs",
  [DashboardWidgetType.DoorsAndLights]: "Türen, Schlösser und Lichter",
  [DashboardWidgetType.FlightAssists]: "Flughilfen an- und ausschalten",
  [DashboardWidgetType.Weapons]: "Deine Waffen und ihre Einstellungen",
  [DashboardWidgetType.Countermeasures]: "Verbleibende Decoys und Noise",
  [DashboardWidgetType.Modes]: "Zwischen SCM und NAV wechseln",
  [DashboardWidgetType.OperatorModes]:
    "Zwischen den Modi wechseln, zum Beispiel Guns, Scan und Mining",
  [DashboardWidgetType.QuantumTravel]:
    "Ziel und Fortschritt deines Quantum-Sprungs",
  [DashboardWidgetType.ShipData]: "Name und Hersteller deines Schiffs",
  [DashboardWidgetType.Vitals]:
    "Gesundheit, Sauerstoff, Hunger, Durst und Puls",
  [DashboardWidgetType.Environment]:
    "Temperatur, Druck, Schwerkraft, Strahlung und Luft",
  [DashboardWidgetType.CrimeStat]: "Dein CrimeStat von 0 bis 5",
  [DashboardWidgetType.Location]: "Wo du bist und ob dort Waffenruhe gilt",
  [DashboardWidgetType.Contract]:
    "Dein verfolgter Auftrag mit Ziel und Fortschritt",
  [DashboardWidgetType.Wallet]: "Dein Kontostand",
  [DashboardWidgetType.Game]: "Bildrate, Ping, Shard und Zustand des Spiels",
  [DashboardWidgetType.Gauge]: "Ein einzelner Wert deiner Wahl",
  [DashboardWidgetType.Action]: "Eine Taste für eine Aktion deiner Wahl",
  [DashboardWidgetType.PageSwitcher]: "Tasten zum Wechseln der Seite",
  [DashboardWidgetType.Group]:
    "Werte und Aktionen für jeden Citizen, der seine Live-Daten teilt",
};

export const SITUATION_LABELS: Readonly<Record<DashboardSituation, string>> = {
  [DashboardSituation.PilotSeat]: "Im Pilotensitz",
  [DashboardSituation.GunnerSeat]: "Am Geschütz",
  [DashboardSituation.CrewSeat]: "Auf einem anderen Sitz",
  [DashboardSituation.OnFoot]: "Zu Fuß",
  [DashboardSituation.Eva]: "Im All (EVA)",
  [DashboardSituation.Mining]: "Beim Mining",
  [DashboardSituation.Salvage]: "Beim Salvage",
  [DashboardSituation.Scanning]: "Beim Scannen",
};

export const SPACING_LABELS: Readonly<Record<DashboardSpacing, string>> = {
  [DashboardSpacing.None]: "Kein",
  [DashboardSpacing.Small]: "Klein",
  [DashboardSpacing.Medium]: "Mittel",
  [DashboardSpacing.Large]: "Groß",
};

export const GAUGE_DISPLAY_LABELS: Readonly<Record<GaugeDisplay, string>> = {
  [GaugeDisplay.Number]: "Zahl",
  [GaugeDisplay.Bar]: "Balken",
  [GaugeDisplay.Ring]: "Ring",
  [GaugeDisplay.Lamp]: "Lampe",
  [GaugeDisplay.Text]: "Text",
};
