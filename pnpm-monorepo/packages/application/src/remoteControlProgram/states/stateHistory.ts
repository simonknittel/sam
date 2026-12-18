import type { PrismaClientType } from "@sam-monorepo/database";
import { Prisma } from "@sam-monorepo/database/client";
import {
  CapabilityId,
  type ConnectorId,
  type StateValue,
} from "@sam-monorepo/domain";

/** The columns of the context of a history row (principle 13) */
export interface StateHistoryContext {
  readonly ownerId: string;
  readonly runtimeId: string;
  readonly connectorId: ConnectorId;
  readonly connectorVersion: number;
  /** The version of the mapping of the gRPC frames that derived the value */
  readonly mappingVersion: number;
  readonly gameEnvironment: string | null;
  readonly gameBuild: string | null;
  readonly observedAt: Date;
  readonly receivedAt: Date;
}

/**
 * The insert of one history row: one column for each field of the value of
 * the capability version (see the history models of
 * `remote_control_program.prisma`). A new capability version with new fields
 * needs new columns. A list is a JSON array in the format of the value. Not
 * `async`: it gives the `PrismaPromise`, thus a batch `$transaction([...])`
 * can run it.
 */
export const createStateHistoryRow = (
  prisma: PrismaClientType,
  stateValue: StateValue,
  historyContext: StateHistoryContext,
): Prisma.PrismaPromise<{ readonly id: string }> => {
  const data = {
    ...historyContext,
    capabilityVersion: stateValue.capability_version,
  };
  const select = { id: true } as const;

  switch (stateValue.capability_id) {
    case CapabilityId.PlayerStatus: {
      const {
        vitals,
        vehicle,
        weapons,
        tracked_contract: trackedContract,
      } = stateValue.value;
      const flightSettings = vehicle?.flight_settings;
      const quantumTravel = vehicle?.quantum_travel;
      const weaponSettings = weapons?.settings;
      return prisma.remoteControlProgramPlayerStatusHistory.create({
        data: {
          ...data,
          vitalsHealthCurrent: vitals?.health.current ?? null,
          vitalsHealthMaximum: vitals?.health.maximum ?? null,
          vitalsOxygenCurrent: vitals?.oxygen.current ?? null,
          vitalsOxygenMaximum: vitals?.oxygen.maximum ?? null,
          vitalsHungerCurrent: vitals?.hunger.current ?? null,
          vitalsHungerMaximum: vitals?.hunger.maximum ?? null,
          vitalsThirstCurrent: vitals?.thirst.current ?? null,
          vitalsThirstMaximum: vitals?.thirst.maximum ?? null,
          vitalsBodyTemperature: vitals?.body_temperature ?? null,
          vitalsHeartRate: vitals?.heart_rate ?? null,
          vitalsGravity: vitals?.gravity ?? null,
          vitalsPressure: vitals?.pressure ?? null,
          vitalsLocomotion: vitals?.locomotion ?? null,
          vitalsCrewRole: vitals?.crew_role ?? null,
          vitalsSeatName: vitals?.seat_name ?? null,
          vitalsOutsideTemperature: vitals?.outside_temperature ?? null,
          vitalsHasBreathableAir: vitals?.has_breathable_air ?? null,
          vitalsPlayerName: vitals?.player_name ?? null,
          vitalsOperatorMode: vitals?.operator_mode ?? null,
          vehicleName: vehicle?.name ?? null,
          vehicleClassName: vehicle?.class_name ?? null,
          vehicleManufacturer: vehicle?.manufacturer ?? null,
          vehicleSpeed: vehicle?.speed ?? null,
          vehicleHydrogenFuel: vehicle?.hydrogen_fuel ?? null,
          vehicleBoostCapacity: vehicle?.boost_capacity ?? null,
          vehicleGLoad: vehicle?.g_load ?? null,
          vehicleAltitudeAboveGround: vehicle?.altitude_above_ground ?? null,
          vehicleCountermeasureDecoys: vehicle?.countermeasures?.decoys ?? null,
          vehicleCountermeasureNoise: vehicle?.countermeasures?.noise ?? null,
          vehiclePowerMain: vehicle?.power.main ?? null,
          vehiclePowerThrusters: vehicle?.power.thrusters ?? null,
          vehiclePowerWeapons: vehicle?.power.weapons ?? null,
          vehiclePowerShields: vehicle?.power.shields ?? null,
          vehicleHasLightsOn: vehicle?.has_lights_on ?? null,
          vehicleIsLanded: vehicle?.is_landed ?? null,
          vehicleLandingGear: vehicle?.landing_gear ?? null,
          vehicleDoors: vehicle?.doors ?? null,
          vehicleMasterMode: vehicle?.master_mode ?? null,
          vehicleShieldsTotal: vehicle?.shields.total ?? null,
          vehicleShieldsFaces: vehicle?.shields.faces ?? Prisma.DbNull,
          vehicleHullHealth: vehicle?.hull_health ?? null,
          vehicleFlightSettingsIsCoupled: flightSettings?.is_coupled ?? null,
          vehicleFlightSettingsHasGravityCompensation:
            flightSettings?.has_gravity_compensation ?? null,
          vehicleFlightSettingsHasGSafe: flightSettings?.has_g_safe ?? null,
          vehicleFlightSettingsHasStickyThrottle:
            flightSettings?.has_sticky_throttle ?? null,
          vehicleFlightSettingsHasSpeedLimiter:
            flightSettings?.has_speed_limiter ?? null,
          vehicleFlightSettingsHasAdvancedHud:
            flightSettings?.has_advanced_hud ?? null,
          vehicleFlightSettingsHasWindCompensation:
            flightSettings?.has_wind_compensation ?? null,
          vehicleFlightSettingsHasLightAmplification:
            flightSettings?.has_light_amplification ?? null,
          vehicleQuantumTravelState: quantumTravel?.state ?? null,
          vehicleQuantumTravelSpool: quantumTravel?.spool ?? null,
          vehicleQuantumTravelCalibration: quantumTravel?.calibration ?? null,
          vehicleQuantumTravelDestinationId:
            quantumTravel?.destination?.id ?? null,
          vehicleQuantumTravelDestinationName:
            quantumTravel?.destination?.name ?? null,
          vehicleQuantumTravelTimeToArrivalSeconds:
            quantumTravel?.time_to_arrival_seconds ?? null,
          vehicleQuantumTravelDistanceMeters:
            quantumTravel?.distance_meters ?? null,
          weaponsSettingsIsGimbalLocked:
            weaponSettings?.is_gimbal_locked ?? null,
          weaponsSettingsHasStaggeredFire:
            weaponSettings?.has_staggered_fire ?? null,
          weaponsSettingsHasPipLag: weaponSettings?.has_pip_lag ?? null,
          weaponsSettingsHasPipSingle: weaponSettings?.has_pip_single ?? null,
          weaponsSettingsHasPipFade: weaponSettings?.has_pip_fade ?? null,
          weaponsSettingsHasPrecisionLines:
            weaponSettings?.has_precision_lines ?? null,
          weaponsSettingsHasUiScale: weaponSettings?.has_ui_scale ?? null,
          weaponsWeapons: weapons?.weapons ?? Prisma.DbNull,
          trackedContractId: trackedContract?.id ?? null,
          trackedContractTitle: trackedContract?.title ?? null,
          trackedContractGiver: trackedContract?.giver ?? null,
          trackedContractObjective: trackedContract?.objective ?? null,
        },
        select,
      });
    }

    case CapabilityId.WalletBalance:
      return prisma.remoteControlProgramWalletBalanceHistory.create({
        data: { ...data, balance: BigInt(stateValue.value.balance) },
        select,
      });

    case CapabilityId.Location: {
      const { locations, jurisdiction, is_armistice_zone } = stateValue.value;
      return prisma.remoteControlProgramLocationHistory.create({
        data: {
          ...data,
          locations,
          jurisdictionId: jurisdiction?.id ?? null,
          jurisdictionName: jurisdiction?.name ?? null,
          isArmisticeZone: is_armistice_zone,
        },
        select,
      });
    }

    case CapabilityId.GameSession: {
      const { state, game_mode, debug } = stateValue.value;
      return prisma.remoteControlProgramGameSessionHistory.create({
        data: {
          ...data,
          state,
          gameMode: game_mode,
          debugFramesPerSecond: debug?.frames_per_second ?? null,
          debugFrameTimeMilliseconds: debug?.frame_time_milliseconds ?? null,
          debugVideoMemoryUsed: debug?.video_memory_used ?? null,
          debugVideoMemoryBudget: debug?.video_memory_budget ?? null,
          debugPingMilliseconds: debug?.ping_milliseconds ?? null,
          debugServerFramesPerSecond: debug?.server_frames_per_second ?? null,
          debugUniverseTime:
            debug === null ? null : BigInt(debug.universe_time),
          debugShard: debug?.shard ?? null,
        },
        select,
      });
    }

    default:
      throw new Error(
        `Unknown state capability: ${JSON.stringify(stateValue satisfies never)}`,
      );
  }
};
