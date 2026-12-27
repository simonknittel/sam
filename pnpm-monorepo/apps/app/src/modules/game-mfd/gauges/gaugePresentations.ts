import { formatShard } from "@/modules/log-analyzer/utils/formatShard";
import {
  getCountermeasureSeverities,
  getShipRatioSeverity,
  getShipValueSeverities,
  getVitalSeverities,
  type CountermeasureSeverities,
  type LiveStatusSeverity,
  type ShipValueSeverities,
  type VitalSeverities,
} from "@/modules/remote-control-program/utils/liveStatus";
import { GaugeFieldId, type PlayerStatusValue } from "@sam-monorepo/domain";
import { formatEntityName, formatEntityNames } from "../utils/formatEntityName";
import { formatShipName } from "../utils/formatShipName";
import { HudIconName } from "../utils/hudIcons";
import {
  CREW_ROLE_TEXTS,
  DEPLOYMENT_TEXTS,
  DOOR_LOCK_TEXTS,
  DOOR_OPEN_TEXTS,
  INTOXICATION_TEXTS,
  LIFE_EVENT_TEXTS,
  LOCOMOTION_TEXTS,
  MASTER_MODE_TEXTS,
  OPERATOR_MODE_TEXTS,
  QUANTUM_STATE_TEXTS,
  SESSION_STATE_TEXTS,
  VEHICLE_TYPE_TEXTS,
  type CodeTexts,
} from "./codeTexts";
import {
  formatTimeLeft,
  formatTimeSince,
  formatUniverseTime,
  type GaugeTimeFormatter,
} from "./formatGaugeTime";

export interface GaugePresentation {
  /** The short label of the official field catalog (see `GAUGE_FIELDS`) */
  readonly label: string;
  readonly icon?: HudIconName;
  readonly fractionDigits?: number;
  /** For a value of the kind "text" */
  readonly formatText?: (text: string) => string;
  /** For a value of the kind "code", which always needs it */
  readonly codeTexts?: CodeTexts;
  /** For a value of the kind "time", which always needs it */
  readonly formatTime?: GaugeTimeFormatter;
  /**
   * For a value with limits, which give the color. The limits are those of the
   * lineup status, thus SAM has one rule. Null: the game gives no value.
   */
  readonly getSeverity?: (
    status: PlayerStatusValue,
  ) => LiveStatusSeverity | null;
  /** The value itself tells how bad something is. It also has the colors green and orange. */
  readonly isRating?: boolean;
}

type SeverityReader = NonNullable<GaugePresentation["getSeverity"]>;

const getVitalSeverity =
  (name: keyof VitalSeverities): SeverityReader =>
  ({ vitals }) =>
    vitals && getVitalSeverities(vitals)[name];

const getShipValueSeverity =
  (name: keyof ShipValueSeverities): SeverityReader =>
  ({ vehicle }) =>
    vehicle && getShipValueSeverities(vehicle)[name];

const getCountermeasureSeverity =
  (name: keyof CountermeasureSeverities): SeverityReader =>
  ({ vehicle }) =>
    vehicle?.countermeasures
      ? getCountermeasureSeverities(vehicle.countermeasures)[name]
      : null;

const getShieldFaceSeverity =
  (index: number): SeverityReader =>
  ({ vehicle }) => {
    const ratio = vehicle?.shields?.faces[index];
    return ratio === undefined ? null : getShipRatioSeverity(ratio);
  };

/** The look of each value of the game */
export const GAUGE_PRESENTATIONS: Readonly<
  Record<GaugeFieldId, GaugePresentation>
> = {
  [GaugeFieldId.Health]: {
    label: "HEALTH",
    icon: HudIconName.Health,
    getSeverity: getVitalSeverity("health"),
  },
  [GaugeFieldId.Oxygen]: {
    label: "OXYGEN",
    icon: HudIconName.Oxygen,
    getSeverity: getVitalSeverity("oxygen"),
  },
  [GaugeFieldId.Hunger]: {
    label: "HUNGER",
    icon: HudIconName.Hunger,
    getSeverity: getVitalSeverity("hunger"),
  },
  [GaugeFieldId.Thirst]: {
    label: "THIRST",
    icon: HudIconName.Thirst,
    getSeverity: getVitalSeverity("thirst"),
  },
  [GaugeFieldId.BodyTemperature]: {
    label: "BODY",
    fractionDigits: 1,
    getSeverity: getVitalSeverity("bodyTemperature"),
  },
  [GaugeFieldId.HeartRate]: {
    label: "PULSE",
    getSeverity: getVitalSeverity("heartRate"),
  },
  [GaugeFieldId.Gravity]: { label: "GRAVITY", fractionDigits: 2 },
  [GaugeFieldId.Pressure]: { label: "PRESSURE" },
  [GaugeFieldId.OutsideTemperature]: {
    label: "OUTSIDE",
    getSeverity: getVitalSeverity("outsideTemperature"),
  },
  [GaugeFieldId.Radiation]: {
    label: "RAD",
    fractionDigits: 2,
    getSeverity: getVitalSeverity("radiation"),
  },
  [GaugeFieldId.BreathableAir]: {
    label: "AIR",
    getSeverity: getVitalSeverity("breathableAir"),
  },
  [GaugeFieldId.CrimeStat]: {
    label: "CRIMESTAT",
    getSeverity: getVitalSeverity("crimeStat"),
    isRating: true,
  },

  [GaugeFieldId.IntoxicationLevel]: {
    label: "DRUG",
    codeTexts: INTOXICATION_TEXTS,
  },
  [GaugeFieldId.Locomotion]: { label: "LOCO", codeTexts: LOCOMOTION_TEXTS },
  [GaugeFieldId.CrewRole]: { label: "ROLE", codeTexts: CREW_ROLE_TEXTS },
  [GaugeFieldId.SeatName]: { label: "SEAT", formatText: formatEntityName },
  [GaugeFieldId.OperatorMode]: {
    label: "OP MODE",
    codeTexts: OPERATOR_MODE_TEXTS,
  },
  [GaugeFieldId.PlayerName]: { label: "PLAYER" },
  [GaugeFieldId.LastLifeEvent]: {
    label: "EVENT",
    codeTexts: LIFE_EVENT_TEXTS,
  },
  [GaugeFieldId.LastLifeEventTime]: {
    label: "EVENT AGO",
    formatTime: formatTimeSince,
  },

  [GaugeFieldId.ShipName]: { label: "SHIP", formatText: formatShipName },
  [GaugeFieldId.ShipClass]: { label: "CLASS" },
  [GaugeFieldId.ShipManufacturer]: { label: "MFR" },
  [GaugeFieldId.ShipType]: { label: "TYPE", codeTexts: VEHICLE_TYPE_TEXTS },
  [GaugeFieldId.Speed]: { label: "SPEED" },
  [GaugeFieldId.VerticalSpeed]: { label: "VS" },
  [GaugeFieldId.Heading]: { label: "HDG" },
  [GaugeFieldId.AltitudeAboveGround]: { label: "GROUND" },
  [GaugeFieldId.AltitudeAboveSeaLevel]: { label: "ALT" },
  [GaugeFieldId.AtmosphericDensity]: { label: "ATMO", fractionDigits: 2 },
  [GaugeFieldId.GForce]: { label: "G-FORCE", fractionDigits: 1 },
  [GaugeFieldId.GForcePeak]: { label: "G PEAK", fractionDigits: 1 },
  [GaugeFieldId.HydrogenFuel]: {
    label: "HYDROGEN",
    icon: HudIconName.Hydrogen,
    getSeverity: getShipValueSeverity("hydrogenFuel"),
  },
  [GaugeFieldId.QuantumFuel]: {
    label: "QUANTUM",
    icon: HudIconName.QuantumTravel,
    getSeverity: getShipValueSeverity("quantumFuel"),
  },
  [GaugeFieldId.BoostOutput]: { label: "BOOST OUT" },
  [GaugeFieldId.BoostReserves]: {
    label: "BOOST",
    getSeverity: getShipValueSeverity("boost"),
  },
  [GaugeFieldId.BoostEngaged]: { label: "BOOST ON" },
  [GaugeFieldId.BoostCritical]: {
    label: "BOOST LOW",
    getSeverity: getShipValueSeverity("boost"),
  },
  [GaugeFieldId.Hull]: {
    label: "HULL",
    icon: HudIconName.Ship,
    getSeverity: getShipValueSeverity("hullHealth"),
  },
  [GaugeFieldId.Shields]: {
    label: "SHIELDS",
    icon: HudIconName.Shield,
    getSeverity: getShipValueSeverity("shields"),
  },
  [GaugeFieldId.ShieldFront]: {
    label: "SHLD F",
    getSeverity: getShieldFaceSeverity(0),
  },
  [GaugeFieldId.ShieldBack]: {
    label: "SHLD B",
    getSeverity: getShieldFaceSeverity(1),
  },
  [GaugeFieldId.ShieldLeft]: {
    label: "SHLD L",
    getSeverity: getShieldFaceSeverity(2),
  },
  [GaugeFieldId.ShieldRight]: {
    label: "SHLD R",
    getSeverity: getShieldFaceSeverity(3),
  },
  [GaugeFieldId.Decoys]: {
    label: "DECOY",
    getSeverity: getCountermeasureSeverity("decoys"),
  },
  [GaugeFieldId.Noise]: {
    label: "NOISE",
    getSeverity: getCountermeasureSeverity("noise"),
  },
  [GaugeFieldId.Landed]: { label: "LANDED" },
  [GaugeFieldId.Lights]: { label: "LIGHTS" },
  [GaugeFieldId.LightAmplification]: { label: "LAMP" },
  [GaugeFieldId.LandingGear]: { label: "GEAR", codeTexts: DEPLOYMENT_TEXTS },
  [GaugeFieldId.Vtol]: { label: "VTOL", codeTexts: DEPLOYMENT_TEXTS },
  [GaugeFieldId.Transformation]: {
    label: "XFORM",
    codeTexts: DEPLOYMENT_TEXTS,
  },
  [GaugeFieldId.Doors]: { label: "DOORS", codeTexts: DOOR_OPEN_TEXTS },
  [GaugeFieldId.DoorLocks]: { label: "DOORLCK", codeTexts: DOOR_LOCK_TEXTS },
  [GaugeFieldId.MasterMode]: { label: "MODE", codeTexts: MASTER_MODE_TEXTS },
  [GaugeFieldId.MasterModeSpooled]: { label: "SPOOLED" },

  [GaugeFieldId.PowerMain]: { label: "MAIN" },
  [GaugeFieldId.PowerThrusters]: { label: "THRUST" },
  [GaugeFieldId.PowerWeapons]: { label: "WEAPONS" },
  [GaugeFieldId.PowerShields]: { label: "SHIELDS" },
  [GaugeFieldId.PowerCoolers]: { label: "COOL" },
  [GaugeFieldId.PowerLifeSupport]: { label: "LIFE" },
  [GaugeFieldId.PowerGravityGenerators]: { label: "GRAV" },
  [GaugeFieldId.PowerSensors]: { label: "RADAR" },

  [GaugeFieldId.Decoupled]: { label: "DECOUPLE" },
  [GaugeFieldId.EnhancedStickPrecision]: { label: "ESP" },
  [GaugeFieldId.GravityCompensation]: { label: "GRAVCOMP" },
  [GaugeFieldId.GSafe]: { label: "G-SAFE" },
  [GaugeFieldId.CruiseControl]: { label: "CRUISE" },
  [GaugeFieldId.SpeedLimiter]: { label: "SPD LIM" },
  [GaugeFieldId.ProximityAssist]: { label: "PROX" },
  [GaugeFieldId.LandingProximityAssist]: { label: "PROX LND" },
  [GaugeFieldId.StabilityAssist]: { label: "STAB" },
  [GaugeFieldId.IfcsCore]: { label: "IFCS" },
  [GaugeFieldId.WindCompensation]: { label: "WINDCOMP" },
  [GaugeFieldId.CommandBehaviour]: { label: "CMD" },
  [GaugeFieldId.SpacebrakeBoost]: { label: "BRK BST" },
  [GaugeFieldId.GSafeOffWhileBoosting]: { label: "GSF BST" },
  [GaugeFieldId.AdvancedHudScm]: { label: "HUD SCM" },
  [GaugeFieldId.AdvancedHudNav]: { label: "HUD NAV" },
  [GaugeFieldId.AdvancedHudLabels]: { label: "HUD LBL" },
  [GaugeFieldId.CoursePrediction]: { label: "CRS PRED" },

  [GaugeFieldId.DecoupledActive]: { label: "DCPL ACT" },
  [GaugeFieldId.EnhancedStickPrecisionActive]: { label: "ESP ACT" },
  [GaugeFieldId.GravityCompensationActive]: { label: "GRAV ACT" },
  [GaugeFieldId.GSafeActive]: { label: "GSAF ACT" },
  [GaugeFieldId.CruiseControlActive]: { label: "CRUS ACT" },
  [GaugeFieldId.SpeedLimiterActive]: { label: "SPD ACT" },
  [GaugeFieldId.ProximityAssistActive]: { label: "PROX ACT" },
  [GaugeFieldId.LandingProximityAssistActive]: { label: "LND ACT" },
  [GaugeFieldId.StabilityAssistActive]: { label: "STAB ACT" },
  [GaugeFieldId.IfcsCoreActive]: { label: "IFCS ACT" },
  [GaugeFieldId.WindCompensationActive]: { label: "WIND ACT" },
  [GaugeFieldId.CommandBehaviourActive]: { label: "CMD ACT" },

  [GaugeFieldId.QuantumState]: { label: "QT", codeTexts: QUANTUM_STATE_TEXTS },
  [GaugeFieldId.QuantumDestination]: { label: "QT DEST" },
  [GaugeFieldId.QuantumDestinationId]: { label: "QT DEST ID" },
  [GaugeFieldId.QuantumSpool]: { label: "QT SPOOL" },
  [GaugeFieldId.QuantumCalibration]: { label: "QT CAL" },
  [GaugeFieldId.QuantumTimeToArrival]: { label: "ETA" },
  [GaugeFieldId.QuantumDistance]: { label: "DISTANCE" },

  [GaugeFieldId.WarningPower]: { label: "PWR" },
  [GaugeFieldId.WarningWeapons]: { label: "WPN" },
  [GaugeFieldId.WarningThrusters]: { label: "THR" },
  [GaugeFieldId.WarningShields]: { label: "SHLD" },
  [GaugeFieldId.WarningCoolers]: { label: "COOL" },
  [GaugeFieldId.WarningQuantumDrive]: { label: "QDRV" },
  [GaugeFieldId.WarningRadar]: { label: "RADR" },
  [GaugeFieldId.WarningProximity]: { label: "PROX" },
  [GaugeFieldId.WarningHit]: { label: "HIT" },
  [GaugeFieldId.WarningMissile]: { label: "MISL" },

  [GaugeFieldId.FreeGimbals]: { label: "GIMBAL" },
  [GaugeFieldId.StaggeredFire]: { label: "STAGGER" },
  [GaugeFieldId.PrecisionLines]: { label: "PREC LN" },
  [GaugeFieldId.SinglePip]: { label: "PIP ONE" },
  [GaugeFieldId.LagPips]: { label: "PIP LAG" },
  [GaugeFieldId.FadingPips]: { label: "PIP FADE" },
  [GaugeFieldId.MagnifiedWeaponUi]: { label: "MAGNIFY" },

  [GaugeFieldId.FallbackConvergence]: { label: "CONV" },
  [GaugeFieldId.WeaponPreset]: { label: "PRESET" },
  [GaugeFieldId.WeaponPresetIndex]: { label: "PRESET NO" },
  [GaugeFieldId.WeaponNames]: {
    label: "WEAPONS",
    formatText: formatEntityNames,
  },
  [GaugeFieldId.WeaponsInstalled]: { label: "WPNS" },
  [GaugeFieldId.WeaponsReady]: { label: "RDY" },
  [GaugeFieldId.WeaponsPowered]: { label: "WPN PWR" },
  [GaugeFieldId.WeaponsInPreset]: { label: "IN PRESET" },

  [GaugeFieldId.ContractTitle]: { label: "CONTRACT" },
  [GaugeFieldId.ContractObjective]: { label: "OBJECTIVE" },
  [GaugeFieldId.ContractGiver]: { label: "GIVER" },
  [GaugeFieldId.ContractObjectivesCompleted]: { label: "OBJ DONE" },
  [GaugeFieldId.ContractObjectivesTotal]: { label: "OBJ TOTAL" },
  [GaugeFieldId.ContractEnd]: {
    label: "TIME LEFT",
    formatTime: formatTimeLeft,
  },
  [GaugeFieldId.ContractId]: { label: "CONTR ID" },

  [GaugeFieldId.Location]: { label: "LOCATION" },
  [GaugeFieldId.StarSystem]: { label: "SYSTEM" },
  [GaugeFieldId.LocationLevels]: { label: "FULL LOC" },
  [GaugeFieldId.LocationId]: { label: "LOC ID" },
  [GaugeFieldId.Jurisdiction]: { label: "LAW" },
  [GaugeFieldId.JurisdictionId]: { label: "LAW ID" },
  [GaugeFieldId.ArmisticeZone]: { label: "ARMISTICE" },
  [GaugeFieldId.Balance]: { label: "WALLET" },
  [GaugeFieldId.FrameRate]: { label: "GAME FPS" },
  [GaugeFieldId.ServerFrameRate]: { label: "SERVER FPS" },
  [GaugeFieldId.Ping]: { label: "PING" },
  [GaugeFieldId.SessionState]: {
    label: "GAME",
    codeTexts: SESSION_STATE_TEXTS,
  },
  [GaugeFieldId.GameMode]: { label: "GAME MODE" },
  [GaugeFieldId.Shard]: {
    label: "SHARD",
    formatText: (shard) => formatShard(shard) ?? shard,
  },
  [GaugeFieldId.UniverseTime]: {
    label: "CLOCK",
    formatTime: formatUniverseTime,
  },
  [GaugeFieldId.FrameTime]: { label: "FRAME", fractionDigits: 1 },
  [GaugeFieldId.VideoMemoryUsed]: { label: "VRAM" },
  [GaugeFieldId.VideoMemoryBudget]: { label: "VRAM MAX" },
};
