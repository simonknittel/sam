import {
  getCountermeasureSeverities,
  getShipValueSeverities,
  getVitalSeverities,
  type LiveStatusSeverity,
} from "@/modules/events/utils/lineupLiveStatus";
import { CapabilityId, type StateValue } from "@sam-monorepo/domain";

/**
 * The severities of the values with limits, by their JSON path: the same
 * rules and colors as in the popover of the lineup status
 */
export const getValueSeverities = (
  state: StateValue,
): ReadonlyMap<string, LiveStatusSeverity> => {
  const severities = new Map<string, LiveStatusSeverity>();
  if (state.capability_id !== CapabilityId.PlayerStatus) return severities;

  const { vitals, vehicle } = state.value;
  if (vitals) {
    const vitalSeverities = getVitalSeverities(vitals);
    severities.set("vitals.health.current", vitalSeverities.health);
    severities.set("vitals.oxygen.current", vitalSeverities.oxygen);
    severities.set("vitals.hunger.current", vitalSeverities.hunger);
    severities.set("vitals.thirst.current", vitalSeverities.thirst);
    severities.set("vitals.body_temperature", vitalSeverities.bodyTemperature);
    severities.set("vitals.heart_rate", vitalSeverities.heartRate);
    severities.set("vitals.has_breathable_air", vitalSeverities.breathableAir);
  }

  if (vehicle) {
    const shipSeverities = getShipValueSeverities(vehicle);
    severities.set("vehicle.hull_health", shipSeverities.hullHealth);
    severities.set("vehicle.shields.total", shipSeverities.shields);
    severities.set("vehicle.power.shields", shipSeverities.shields);
  }

  if (vehicle?.countermeasures) {
    const countermeasureSeverities = getCountermeasureSeverities(
      vehicle.countermeasures,
    );
    severities.set(
      "vehicle.countermeasures.decoys",
      countermeasureSeverities.decoys,
    );
    severities.set(
      "vehicle.countermeasures.noise",
      countermeasureSeverities.noise,
    );
  }

  return severities;
};
