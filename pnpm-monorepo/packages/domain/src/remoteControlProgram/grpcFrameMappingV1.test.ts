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
const writePlayerState = (writer: BinaryWriter, walletBalance: number) =>
  writer
    .tag(2, WireType.LengthDelimited)
    .fork()
    .tag(4, WireType.Varint)
    .int64(walletBalance)
    .join();

test("a frame without a part of the player gives no value of that part", () => {
  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, new Uint8Array())).toEqual({
    success: true,
    values: [],
    refusedValues: [],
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
    refusedValues: [],
  });
});

test("a value outside the range of its schema gives no value of its capability", () => {
  const writer = new BinaryWriter()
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
    .float(5_000)
    .join();
  const frame = writePlayerState(writer, 1_000).join().finish();

  expect(mapGrpcFrame(GRPC_FRAME_MAPPING_V1, frame)).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        value: { balance: 1_000 },
      },
    ],
    refusedValues: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.vitals.heart_rate",
      },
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
