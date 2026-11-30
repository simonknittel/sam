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
    case CapabilityId.PlayerVitals: {
      const { value } = stateValue;
      return prisma.remoteControlProgramPlayerVitalsHistory.create({
        data: {
          ...data,
          healthCurrent: value.health.current,
          healthMaximum: value.health.maximum,
          oxygenCurrent: value.oxygen.current,
          oxygenMaximum: value.oxygen.maximum,
          hungerCurrent: value.hunger.current,
          hungerMaximum: value.hunger.maximum,
          thirstCurrent: value.thirst.current,
          thirstMaximum: value.thirst.maximum,
          bodyTemperature: value.body_temperature,
          heartRate: value.heart_rate,
          gravity: value.gravity,
          pressure: value.pressure,
          locomotion: value.locomotion,
          crewRole: value.crew_role,
          seatName: value.seat_name,
          outsideTemperature: value.outside_temperature,
          hasBreathableAir: value.has_breathable_air,
        },
        select,
      });
    }

    case CapabilityId.ShipStatus: {
      const { vehicle } = stateValue.value;
      return prisma.remoteControlProgramShipStatusHistory.create({
        data: {
          ...data,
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
