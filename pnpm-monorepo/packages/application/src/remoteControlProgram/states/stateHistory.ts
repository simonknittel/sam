import type { PrismaClientType } from "@sam-monorepo/database";
import type { Prisma } from "@sam-monorepo/database/client";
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
 * needs new columns. Not `async`: it gives the `PrismaPromise`, thus a batch
 * `$transaction([...])` can run it.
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
      const { vitals, vehicle } = stateValue.value;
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
          vehicleName: vehicle?.name ?? null,
          vehicleClassName: vehicle?.class_name ?? null,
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
          vehicleIsDecoupled: vehicle?.is_decoupled ?? null,
          vehicleMasterModeLamp: vehicle?.master_mode_lamp ?? null,
        },
        select,
      });
    }

    case CapabilityId.WalletBalance:
      return prisma.remoteControlProgramWalletBalanceHistory.create({
        data: { ...data, balance: BigInt(stateValue.value.balance) },
        select,
      });

    default:
      throw new Error(
        `Unknown state capability: ${JSON.stringify(stateValue satisfies never)}`,
      );
  }
};
