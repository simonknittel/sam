import {
  getCountermeasureSeverities,
  getShipValueSeverities,
  getVitalSeverities,
  LiveStatusSeverity,
} from "@/modules/events/utils/lineupLiveStatus";
import {
  CapabilityId,
  GaugeFieldId,
  type PlayerStatusValue,
  type StateValue,
} from "@sam-monorepo/domain";
import { HudTone } from "../utils/hudTones";

/** The HUD has one color less than the lineup: orange and red are both red */
export const getSeverityTone = (severity: LiveStatusSeverity): HudTone => {
  switch (severity) {
    case LiveStatusSeverity.None:
      return HudTone.Accent;
    case LiveStatusSeverity.Low:
      return HudTone.Caution;
    case LiveStatusSeverity.Medium:
    case LiveStatusSeverity.High:
      return HudTone.Warning;
    default:
      throw new Error(`Unknown severity: ${severity satisfies never}`);
  }
};

const getPlayerStatusSeverity = (
  fieldId: GaugeFieldId,
  { vitals, vehicle }: PlayerStatusValue,
): LiveStatusSeverity | null => {
  switch (fieldId) {
    case GaugeFieldId.Health:
      return vitals && getVitalSeverities(vitals).health;
    case GaugeFieldId.Oxygen:
      return vitals && getVitalSeverities(vitals).oxygen;
    case GaugeFieldId.Hunger:
      return vitals && getVitalSeverities(vitals).hunger;
    case GaugeFieldId.Thirst:
      return vitals && getVitalSeverities(vitals).thirst;
    case GaugeFieldId.BodyTemperature:
      return vitals && getVitalSeverities(vitals).bodyTemperature;
    case GaugeFieldId.HeartRate:
      return vitals && getVitalSeverities(vitals).heartRate;
    case GaugeFieldId.OutsideTemperature:
      return vitals && getVitalSeverities(vitals).outsideTemperature;
    case GaugeFieldId.Radiation:
      return vitals && getVitalSeverities(vitals).radiation;
    case GaugeFieldId.BreathableAir:
      return vitals && getVitalSeverities(vitals).breathableAir;
    case GaugeFieldId.CrimeStat:
      return vitals && vitals.crime_stat > 0 ? LiveStatusSeverity.High : null;
    case GaugeFieldId.HydrogenFuel:
      return vehicle && getShipValueSeverities(vehicle).hydrogenFuel;
    case GaugeFieldId.QuantumFuel:
      return vehicle && getShipValueSeverities(vehicle).quantumFuel;
    case GaugeFieldId.Hull:
      return vehicle && getShipValueSeverities(vehicle).hullHealth;
    case GaugeFieldId.Shields:
      return vehicle && getShipValueSeverities(vehicle).shields;
    case GaugeFieldId.BoostCritical:
    case GaugeFieldId.BoostReserves:
      return vehicle?.boost.is_critical ? LiveStatusSeverity.High : null;
    case GaugeFieldId.Decoys:
      return vehicle?.countermeasures
        ? getCountermeasureSeverities(vehicle.countermeasures).decoys
        : null;
    case GaugeFieldId.Noise:
      return vehicle?.countermeasures
        ? getCountermeasureSeverities(vehicle.countermeasures).noise
        : null;
    // The other values have no limits
    default:
      return null;
  }
};

/** The limits are the limits of the lineup status, thus SAM has one rule */
export const getGaugeTone = (
  fieldId: GaugeFieldId,
  state: StateValue | null,
): HudTone => {
  const severity =
    state?.capability_id === CapabilityId.PlayerStatus
      ? getPlayerStatusSeverity(fieldId, state.value)
      : null;

  return getSeverityTone(severity ?? LiveStatusSeverity.None);
};
