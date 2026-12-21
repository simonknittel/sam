import {
  getCountermeasureSeverities,
  getShipValueSeverities,
  getVitalSeverities,
  LiveStatusSeverity,
  type CountermeasureSeverities,
  type ShipValueSeverities,
  type VitalSeverities,
} from "@/modules/remote-control-program/utils/liveStatus";
import { GaugeFieldId, type PlayerStatusValue } from "@sam-monorepo/domain";
import { HudIconName } from "../utils/hudIcons";

export interface GaugePresentation {
  /** The short label of the official field catalog (see `GAUGE_FIELDS`) */
  readonly label: string;
  readonly icon?: HudIconName;
  readonly fractionDigits?: number;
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

const getBoostSeverity: SeverityReader = ({ vehicle }) =>
  vehicle?.boost.is_critical ? LiveStatusSeverity.High : null;

const getCrimeStatSeverity: SeverityReader = ({ vitals }) => {
  if (!vitals) return null;

  if (vitals.crime_stat >= 4) return LiveStatusSeverity.High;
  if (vitals.crime_stat >= 3) return LiveStatusSeverity.Medium;
  if (vitals.crime_stat >= 1) return LiveStatusSeverity.Low;
  return LiveStatusSeverity.None;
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
    getSeverity: getCrimeStatSeverity,
    isRating: true,
  },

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
    getSeverity: getBoostSeverity,
  },
  [GaugeFieldId.BoostEngaged]: { label: "BOOST ON" },
  [GaugeFieldId.BoostCritical]: {
    label: "BOOST LOW",
    getSeverity: getBoostSeverity,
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

  [GaugeFieldId.ArmisticeZone]: { label: "ARMISTICE" },
  [GaugeFieldId.Balance]: { label: "WALLET" },
  [GaugeFieldId.FrameRate]: { label: "GAME FPS" },
  [GaugeFieldId.ServerFrameRate]: { label: "SERVER FPS" },
  [GaugeFieldId.Ping]: { label: "PING" },
};
