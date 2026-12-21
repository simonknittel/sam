import {
  getCountermeasureSeverities,
  getLifeState,
  getShipValueSeverities,
  getVitalSeverities,
  LifeState,
  LiveStatusSeverity,
} from "@/modules/remote-control-program/utils/liveStatus";
import { CapabilityId, type StateValue } from "@sam-monorepo/domain";

/**
 * The severities of the values with limits, by their JSON path: the same
 * rules and colors as in the popover of the lineup status. A value that the
 * game does not give has no severity.
 */
export const getValueSeverities = (
  state: StateValue,
): ReadonlyMap<string, LiveStatusSeverity> => {
  const severities = new Map<string, LiveStatusSeverity>();
  if (state.capability_id !== CapabilityId.PlayerStatus) return severities;

  const { vitals, vehicle, last_life_event } = state.value;
  if (vitals) {
    const vitalSeverities = getVitalSeverities(vitals);
    severities.set("vitals.health.current", vitalSeverities.health);
    severities.set("vitals.oxygen.current", vitalSeverities.oxygen);
    severities.set("vitals.hunger.current", vitalSeverities.hunger);
    severities.set("vitals.thirst.current", vitalSeverities.thirst);
    severities.set("vitals.body_temperature", vitalSeverities.bodyTemperature);
    severities.set("vitals.heart_rate", vitalSeverities.heartRate);
    severities.set(
      "vitals.outside_temperature",
      vitalSeverities.outsideTemperature,
    );
    severities.set("vitals.ambient_radiation_rate", vitalSeverities.radiation);
    severities.set("vitals.has_breathable_air", vitalSeverities.breathableAir);
    severities.set("vitals.crime_stat", vitalSeverities.crimeStat);
  }

  if (getLifeState(last_life_event) !== LifeState.Alive)
    severities.set("last_life_event.type", LiveStatusSeverity.High);

  if (vehicle) {
    const shipSeverities = getShipValueSeverities(vehicle);
    if (vehicle.hydrogen_fuel !== null)
      severities.set("vehicle.hydrogen_fuel", shipSeverities.hydrogenFuel);
    if (vehicle.quantum_fuel !== null)
      severities.set("vehicle.quantum_fuel", shipSeverities.quantumFuel);
    if (vehicle.hull_health !== null)
      severities.set("vehicle.hull_health", shipSeverities.hullHealth);
    severities.set("vehicle.boost.reserves", shipSeverities.boost);
    severities.set("vehicle.boost.is_critical", shipSeverities.boost);
    if (vehicle.shields !== null) {
      severities.set("vehicle.shields.total", shipSeverities.shields);
      if (vehicle.power !== null)
        severities.set("vehicle.power.shields", shipSeverities.shields);
    }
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
