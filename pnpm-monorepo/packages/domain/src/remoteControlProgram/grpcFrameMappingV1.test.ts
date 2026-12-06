import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { expect, test } from "vitest";
import { CapabilityId } from "./catalog.js";
import { GRPC_FRAME_MAPPING_V1 } from "./grpcFrameMappingV1.js";
import { mapGrpcFrame } from "./grpcFrameMappings.js";

/**
 * The cases of the shared test data are in `fixtures.test.ts`. These cases
 * have parts that the recordings do not have.
 */

/** The state of the player (6.2) with the wallet balance (6.2.4) */
const writePlayerState = (
  writer: BinaryWriter,
  walletBalance: bigint | number,
) =>
  writer
    .tag(2, WireType.LengthDelimited)
    .fork()
    .tag(4, WireType.Varint)
    .int64(walletBalance)
    .join();

/**
 * The part of the player (6) with the vitals (6.1) and a wallet balance of
 * 1,000
 */
const writePlayer = (writer: BinaryWriter, heartRate: number) =>
  writePlayerState(
    writer
      .tag(6, WireType.LengthDelimited)
      .fork()
      .tag(1, WireType.LengthDelimited)
      .fork()
      // The health (6.1.1) with a maximum of 100
      .tag(1, WireType.LengthDelimited)
      .fork()
      .tag(2, WireType.Bit32)
      .float(100)
      .join()
      // The heart rate (6.1.7)
      .tag(7, WireType.Bit32)
      .float(heartRate)
      .join(),
    1_000,
  ).join();

const WALLET_BALANCE = {
  capability_id: CapabilityId.WalletBalance,
  capability_version: 1,
  value: { balance: 1_000 },
};

test("a frame without a part of the player gives no value of that part", () => {
  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, new Uint8Array())).toEqual({
    success: true,
    values: [],
    refusedFields: [],
  });

  const frame = writePlayerState(
    new BinaryWriter().tag(6, WireType.LengthDelimited).fork(),
    4_970_074,
  )
    .join()
    .finish();
  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame)).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 1,
        value: { vitals: null, vehicle: null },
      },
      {
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        value: { balance: 4_970_074 },
      },
    ],
    refusedFields: [],
  });
});

test("a field of the vitals outside of its schema makes only the vitals null", () => {
  const writer = new BinaryWriter()
    // The vehicle (3) with the name (3.2.1) and the class name (3.2.2)
    .tag(3, WireType.LengthDelimited)
    .fork()
    .tag(2, WireType.LengthDelimited)
    .fork()
    .tag(1, WireType.LengthDelimited)
    .string("AEGS_Tiburon_942389233209")
    .tag(2, WireType.LengthDelimited)
    .string("AEGS_Tiburon")
    .join()
    .join();
  const frame = writePlayer(writer, 5_000).finish();

  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame)).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 1,
        value: {
          vitals: null,
          vehicle: {
            name: "AEGS_Tiburon_942389233209",
            class_name: "AEGS_Tiburon",
            speed: 0,
            hydrogen_fuel: 0,
            boost_capacity: 0,
            g_load: 0,
            altitude_above_ground: 0,
            countermeasures: null,
            power: {
              main: false,
              thrusters: false,
              weapons: false,
              shields: false,
            },
            has_lights_on: false,
            is_decoupled: true,
            master_mode_lamp: 0,
          },
        },
      },
      WALLET_BALANCE,
    ],
    refusedFields: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.vitals.heart_rate",
      },
    ],
  });
});

test("a field of the vehicle outside of its schema makes only the vehicle null", () => {
  // The vehicle (3) without a name
  const writer = new BinaryWriter()
    .tag(3, WireType.LengthDelimited)
    .fork()
    .join();
  const frame = writePlayer(writer, 72).finish();

  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame)).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 1,
        value: {
          vitals: {
            health: { current: 0, maximum: 100 },
            oxygen: { current: 0, maximum: 0 },
            hunger: { current: 0, maximum: 0 },
            thirst: { current: 0, maximum: 0 },
            body_temperature: 0,
            heart_rate: 72,
            gravity: 0,
            pressure: 0,
            locomotion: 0,
            crew_role: 0,
            seat_name: null,
            outside_temperature: 0,
            has_breathable_air: false,
          },
          vehicle: null,
        },
      },
      WALLET_BALANCE,
    ],
    refusedFields: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.vehicle.name",
      },
    ],
  });
});

test("a wallet balance outside of its schema gives no wallet_balance", () => {
  const frame = writePlayerState(
    new BinaryWriter().tag(6, WireType.LengthDelimited).fork(),
    2n ** 53n + 2n,
  )
    .join()
    .finish();

  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame)).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 1,
        value: { vitals: null, vehicle: null },
      },
    ],
    refusedFields: [
      { capabilityId: CapabilityId.WalletBalance, field: "value.balance" },
    ],
  });
});

test("a frame that does not decode gives an error without values", () => {
  // The part of the player (6) as a number
  const frame = new BinaryWriter()
    .tag(6, WireType.Varint)
    .int32(4_970_074)
    .finish();

  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame)).toEqual({
    success: false,
    reason: "The field 6 has the wire type 0, not 2",
  });
  expect(
    mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame.subarray(0, frame.length - 1)),
  ).toMatchObject({ success: false });
});
