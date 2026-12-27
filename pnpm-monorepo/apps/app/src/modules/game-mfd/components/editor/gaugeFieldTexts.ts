import { GaugeFieldId } from "@sam-monorepo/domain";

/** The groups of the values in the editor, in the order of the list */
export enum GaugeFieldGroup {
  Player = "player",
  Surroundings = "surroundings",
  Flight = "flight",
  Ship = "ship",
  Systems = "systems",
  FlightSettings = "flight_settings",
  QuantumTravel = "quantum_travel",
  Warnings = "warnings",
  Weapons = "weapons",
  Contract = "contract",
  Game = "game",
}

export const GAUGE_FIELD_GROUP_TEXTS: Readonly<
  Record<GaugeFieldGroup, string>
> = {
  [GaugeFieldGroup.Player]: "Charakter",
  [GaugeFieldGroup.Surroundings]: "Umgebung",
  [GaugeFieldGroup.Flight]: "Flug",
  [GaugeFieldGroup.Ship]: "Schiff",
  [GaugeFieldGroup.Systems]: "Energie",
  [GaugeFieldGroup.FlightSettings]: "Flughilfen und HUD",
  [GaugeFieldGroup.QuantumTravel]: "Quantum Travel",
  [GaugeFieldGroup.Warnings]: "Warnlampen",
  [GaugeFieldGroup.Weapons]: "Waffen",
  [GaugeFieldGroup.Contract]: "Auftrag",
  [GaugeFieldGroup.Game]: "Spiel",
};

interface GaugeFieldText {
  readonly group: GaugeFieldGroup;
  readonly name: string;
}

const inGroup =
  (group: GaugeFieldGroup) =>
  (name: string): GaugeFieldText => ({ group, name });

const player = inGroup(GaugeFieldGroup.Player);
const surroundings = inGroup(GaugeFieldGroup.Surroundings);
const flight = inGroup(GaugeFieldGroup.Flight);
const ship = inGroup(GaugeFieldGroup.Ship);
const systems = inGroup(GaugeFieldGroup.Systems);
const flightSettings = inGroup(GaugeFieldGroup.FlightSettings);
const quantumTravel = inGroup(GaugeFieldGroup.QuantumTravel);
const warnings = inGroup(GaugeFieldGroup.Warnings);
const weapons = inGroup(GaugeFieldGroup.Weapons);
const contract = inGroup(GaugeFieldGroup.Contract);
const game = inGroup(GaugeFieldGroup.Game);

/** The values of the game, for the editor. The widget shows the English label. */
export const GAUGE_FIELD_TEXTS: Readonly<Record<GaugeFieldId, GaugeFieldText>> =
  {
    [GaugeFieldId.Health]: player("Gesundheit"),
    [GaugeFieldId.Oxygen]: player("Sauerstoff im Blut"),
    [GaugeFieldId.Hunger]: player("Hunger"),
    [GaugeFieldId.Thirst]: player("Durst"),
    [GaugeFieldId.BodyTemperature]: player("Körpertemperatur"),
    [GaugeFieldId.HeartRate]: player("Puls"),
    [GaugeFieldId.Gravity]: surroundings("Schwerkraft"),
    [GaugeFieldId.Pressure]: surroundings("Luftdruck"),
    [GaugeFieldId.OutsideTemperature]: surroundings("Außentemperatur"),
    [GaugeFieldId.Radiation]: surroundings("Strahlung"),
    [GaugeFieldId.BreathableAir]: surroundings("Atembare Luft"),
    [GaugeFieldId.CrimeStat]: player("CrimeStat"),

    [GaugeFieldId.IntoxicationLevel]: player("Rauschzustand"),
    [GaugeFieldId.Locomotion]: player("Fortbewegung"),
    [GaugeFieldId.CrewRole]: player("Rolle an Bord"),
    [GaugeFieldId.SeatName]: player("Sitzplatz"),
    [GaugeFieldId.OperatorMode]: player("Operator Mode"),
    [GaugeFieldId.PlayerName]: player("Name im Spiel"),
    [GaugeFieldId.LastLifeEvent]: player(
      "Letztes Ereignis (Spawn, Tod oder außer Gefecht)",
    ),
    [GaugeFieldId.LastLifeEventTime]: player("Zeit seit dem letzten Ereignis"),

    [GaugeFieldId.ShipName]: ship("Name des Schiffs"),
    [GaugeFieldId.ShipClass]: ship("Technischer Name des Schiffs"),
    [GaugeFieldId.ShipManufacturer]: ship("Hersteller des Schiffs"),
    [GaugeFieldId.ShipType]: ship("Art des Fahrzeugs"),
    [GaugeFieldId.Speed]: flight("Geschwindigkeit"),
    [GaugeFieldId.VerticalSpeed]: flight("Steigrate"),
    [GaugeFieldId.Heading]: flight("Flugrichtung"),
    [GaugeFieldId.AltitudeAboveGround]: flight("Höhe über dem Boden"),
    [GaugeFieldId.AltitudeAboveSeaLevel]: flight("Höhe"),
    [GaugeFieldId.AtmosphericDensity]: flight("Dichte der Atmosphäre"),
    [GaugeFieldId.GForce]: flight("G-Kraft"),
    [GaugeFieldId.GForcePeak]: flight("Höchste G-Kraft"),
    [GaugeFieldId.HydrogenFuel]: ship("Hydrogen"),
    [GaugeFieldId.QuantumFuel]: ship("Quantum Fuel"),
    [GaugeFieldId.BoostOutput]: flight("Boost-Leistung"),
    [GaugeFieldId.BoostReserves]: flight("Verbleibender Boost"),
    [GaugeFieldId.BoostEngaged]: flight("Boost aktiv"),
    [GaugeFieldId.BoostCritical]: flight("Boost fast leer"),
    [GaugeFieldId.Hull]: ship("Hülle"),
    [GaugeFieldId.Shields]: ship("Schilde"),
    [GaugeFieldId.ShieldFront]: ship("Schild vorne"),
    [GaugeFieldId.ShieldBack]: ship("Schild hinten"),
    [GaugeFieldId.ShieldLeft]: ship("Schild links"),
    [GaugeFieldId.ShieldRight]: ship("Schild rechts"),
    [GaugeFieldId.Decoys]: ship("Decoys"),
    [GaugeFieldId.Noise]: ship("Noise"),
    [GaugeFieldId.Landed]: ship("Gelandet"),
    [GaugeFieldId.Lights]: ship("Außenlicht"),
    [GaugeFieldId.LightAmplification]: ship("Restlichtverstärker"),
    [GaugeFieldId.LandingGear]: ship("Fahrwerk"),
    [GaugeFieldId.Vtol]: ship("VTOL"),
    [GaugeFieldId.Transformation]: ship("Umbau des Schiffs"),
    [GaugeFieldId.Doors]: ship("Türen"),
    [GaugeFieldId.DoorLocks]: ship("Türschlösser"),
    [GaugeFieldId.MasterMode]: flight("Modus (SCM oder NAV)"),
    [GaugeFieldId.MasterModeSpooled]: flight("Modus (SCM oder NAV) bereit"),

    [GaugeFieldId.PowerMain]: systems("Hauptenergie"),
    [GaugeFieldId.PowerThrusters]: systems("Triebwerke"),
    [GaugeFieldId.PowerWeapons]: systems("Waffen"),
    [GaugeFieldId.PowerShields]: systems("Schilde"),
    [GaugeFieldId.PowerCoolers]: systems("Kühlung"),
    [GaugeFieldId.PowerLifeSupport]: systems("Lebenserhaltung"),
    [GaugeFieldId.PowerGravityGenerators]: systems("Künstliche Schwerkraft"),
    [GaugeFieldId.PowerSensors]: systems("Sensoren"),

    [GaugeFieldId.Decoupled]: flightSettings("Entkoppelter Flug"),
    [GaugeFieldId.EnhancedStickPrecision]: flightSettings(
      "ESP (feinere Steuerung beim Zielen)",
    ),
    [GaugeFieldId.GravityCompensation]: flightSettings("Schwerkraftausgleich"),
    [GaugeFieldId.GSafe]: flightSettings("G-Safe"),
    [GaugeFieldId.CruiseControl]: flightSettings("Cruise Control"),
    [GaugeFieldId.SpeedLimiter]: flightSettings("Tempolimit"),
    [GaugeFieldId.ProximityAssist]: flightSettings("Annäherungshilfe"),
    [GaugeFieldId.LandingProximityAssist]: flightSettings(
      "Annäherungshilfe beim Landen",
    ),
    [GaugeFieldId.StabilityAssist]: flightSettings("Stabilitätshilfe"),
    [GaugeFieldId.IfcsCore]: flightSettings("IFCS"),
    [GaugeFieldId.WindCompensation]: flightSettings("Windausgleich"),
    [GaugeFieldId.CommandBehaviour]: flightSettings("Command Behaviour"),
    [GaugeFieldId.SpacebrakeBoost]: flightSettings("Boost beim Bremsen"),
    [GaugeFieldId.GSafeOffWhileBoosting]: flightSettings(
      "G-Safe aus beim Boosten",
    ),
    [GaugeFieldId.AdvancedHudScm]: flightSettings("Erweitertes HUD (SCM)"),
    [GaugeFieldId.AdvancedHudNav]: flightSettings("Erweitertes HUD (NAV)"),
    [GaugeFieldId.AdvancedHudLabels]: flightSettings(
      "Beschriftung im erweiterten HUD",
    ),
    [GaugeFieldId.CoursePrediction]: flightSettings("Kursvorhersage"),

    [GaugeFieldId.DecoupledActive]: flightSettings(
      "Entkoppelter Flug (gerade wirksam)",
    ),
    [GaugeFieldId.EnhancedStickPrecisionActive]: flightSettings(
      "ESP (gerade wirksam)",
    ),
    [GaugeFieldId.GravityCompensationActive]: flightSettings(
      "Schwerkraftausgleich (gerade wirksam)",
    ),
    [GaugeFieldId.GSafeActive]: flightSettings("G-Safe (gerade wirksam)"),
    [GaugeFieldId.CruiseControlActive]: flightSettings(
      "Cruise Control (gerade wirksam)",
    ),
    [GaugeFieldId.SpeedLimiterActive]: flightSettings(
      "Tempolimit (gerade wirksam)",
    ),
    [GaugeFieldId.ProximityAssistActive]: flightSettings(
      "Annäherungshilfe (gerade wirksam)",
    ),
    [GaugeFieldId.LandingProximityAssistActive]: flightSettings(
      "Annäherungshilfe beim Landen (gerade wirksam)",
    ),
    [GaugeFieldId.StabilityAssistActive]: flightSettings(
      "Stabilitätshilfe (gerade wirksam)",
    ),
    [GaugeFieldId.IfcsCoreActive]: flightSettings("IFCS (gerade wirksam)"),
    [GaugeFieldId.WindCompensationActive]: flightSettings(
      "Windausgleich (gerade wirksam)",
    ),
    [GaugeFieldId.CommandBehaviourActive]: flightSettings(
      "Command Behaviour (gerade wirksam)",
    ),

    [GaugeFieldId.QuantumState]: quantumTravel("Zustand des Antriebs"),
    [GaugeFieldId.QuantumDestination]: quantumTravel("Ziel"),
    [GaugeFieldId.QuantumDestinationId]: quantumTravel(
      "Technischer Name des Ziels",
    ),
    [GaugeFieldId.QuantumSpool]: quantumTravel("Aufladen des Antriebs"),
    [GaugeFieldId.QuantumCalibration]: quantumTravel("Kalibrierung"),
    [GaugeFieldId.QuantumTimeToArrival]: quantumTravel("Zeit bis zur Ankunft"),
    [GaugeFieldId.QuantumDistance]: quantumTravel("Entfernung zum Ziel"),

    [GaugeFieldId.WarningPower]: warnings("Energie"),
    [GaugeFieldId.WarningWeapons]: warnings("Waffen"),
    [GaugeFieldId.WarningThrusters]: warnings("Triebwerke"),
    [GaugeFieldId.WarningShields]: warnings("Schilde"),
    [GaugeFieldId.WarningCoolers]: warnings("Kühlung"),
    [GaugeFieldId.WarningQuantumDrive]: warnings("Quantum-Antrieb"),
    [GaugeFieldId.WarningRadar]: warnings("Radar"),
    [GaugeFieldId.WarningProximity]: warnings("Gefährliche Nähe"),
    [GaugeFieldId.WarningHit]: warnings("Treffer"),
    [GaugeFieldId.WarningMissile]: warnings("Rakete"),

    [GaugeFieldId.FreeGimbals]: weapons("Bewegliche Waffen"),
    [GaugeFieldId.StaggeredFire]: weapons("Versetztes Feuer"),
    [GaugeFieldId.PrecisionLines]: weapons("Ziellinien"),
    [GaugeFieldId.SinglePip]: weapons("Ein gemeinsamer PIP"),
    [GaugeFieldId.LagPips]: weapons("PIP hinter dem Ziel (Lag)"),
    [GaugeFieldId.FadingPips]: weapons("PIPs ausblenden"),
    [GaugeFieldId.MagnifiedWeaponUi]: weapons("Vergrößerte Waffenanzeige"),

    [GaugeFieldId.FallbackConvergence]: weapons("Feste Konvergenz ohne Ziel"),
    [GaugeFieldId.WeaponPreset]: weapons("Waffen-Preset"),
    [GaugeFieldId.WeaponPresetIndex]: weapons("Nummer des Waffen-Presets"),
    [GaugeFieldId.WeaponNames]: weapons("Namen der Waffen"),
    [GaugeFieldId.WeaponsInstalled]: weapons("Anzahl der Waffen"),
    [GaugeFieldId.WeaponsReady]: weapons("Feuerbereite Waffen"),
    [GaugeFieldId.WeaponsPowered]: weapons("Waffen mit Energie"),
    [GaugeFieldId.WeaponsInPreset]: weapons("Waffen im Preset"),

    [GaugeFieldId.ContractTitle]: contract("Titel des Auftrags"),
    [GaugeFieldId.ContractObjective]: contract("Aktuelles Ziel des Auftrags"),
    [GaugeFieldId.ContractGiver]: contract("Auftraggeber"),
    [GaugeFieldId.ContractObjectivesCompleted]: contract("Erledigte Ziele"),
    [GaugeFieldId.ContractObjectivesTotal]: contract("Anzahl der Ziele"),
    [GaugeFieldId.ContractEnd]: contract("Verbleibende Zeit"),
    [GaugeFieldId.ContractId]: contract("Technische ID des Auftrags"),

    [GaugeFieldId.Location]: surroundings("Standort"),
    [GaugeFieldId.StarSystem]: surroundings("Sternensystem"),
    [GaugeFieldId.LocationLevels]: surroundings("Standort mit allen Ebenen"),
    [GaugeFieldId.LocationId]: surroundings("Technischer Name des Standorts"),
    [GaugeFieldId.Jurisdiction]: surroundings("Jurisdiktion"),
    [GaugeFieldId.JurisdictionId]: surroundings(
      "Technischer Name der Jurisdiktion",
    ),
    [GaugeFieldId.ArmisticeZone]: surroundings("Waffenruhe"),
    [GaugeFieldId.Balance]: player("Kontostand"),
    [GaugeFieldId.FrameRate]: game("Bildrate des Spiels"),
    [GaugeFieldId.ServerFrameRate]: game("Bildrate des Servers"),
    [GaugeFieldId.Ping]: game("Ping"),
    [GaugeFieldId.SessionState]: game("Zustand des Spiels"),
    [GaugeFieldId.GameMode]: game("Spielmodus"),
    [GaugeFieldId.Shard]: game("Shard"),
    [GaugeFieldId.UniverseTime]: game("Datum und Uhrzeit im Universum"),
    [GaugeFieldId.FrameTime]: game("Zeit pro Bild"),
    [GaugeFieldId.VideoMemoryUsed]: game("Belegter Grafikspeicher"),
    [GaugeFieldId.VideoMemoryBudget]: game("Verfügbarer Grafikspeicher"),
  };
