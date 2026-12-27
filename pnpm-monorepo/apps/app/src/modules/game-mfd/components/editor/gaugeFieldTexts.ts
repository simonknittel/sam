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

    [GaugeFieldId.ShipName]: ship("Name des Schiffs"),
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
    [GaugeFieldId.Decoys]: ship("Decoys"),
    [GaugeFieldId.Noise]: ship("Noise"),
    [GaugeFieldId.Landed]: ship("Gelandet"),
    [GaugeFieldId.Lights]: ship("Außenlicht"),
    [GaugeFieldId.LightAmplification]: ship("Restlichtverstärker"),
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

    [GaugeFieldId.ArmisticeZone]: surroundings("Waffenruhe"),
    [GaugeFieldId.Balance]: player("Kontostand"),
    [GaugeFieldId.FrameRate]: game("Bildrate des Spiels"),
    [GaugeFieldId.ServerFrameRate]: game("Bildrate des Servers"),
    [GaugeFieldId.Ping]: game("Ping"),
  };
