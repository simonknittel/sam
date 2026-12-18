import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { expect, test } from "vitest";
import { CapabilityId } from "./catalog.js";
import { TELEMETRY_STREAM_RESPONSE } from "./gameTelemetryDefinitions.js";
import type { GrpcFrameFieldLabel } from "./grpcFrameMapping.js";
import {
  findRawFrameFieldLabel,
  RawFrameFieldKind,
  readRawFrameFields,
} from "./rawFrameFields.js";

const SHIELD_FACES = new Uint8Array([0, 0, 128, 63, 0, 0, 0, 63]);

/**
 * A frame with each kind: a vehicle (3.2) with a name, an empty flight
 * message, packed floats and a double, two weapons (4.4), and fields of the
 * game part (9) that the definition does not know: a number and bytes that
 * are neither a text nor a message
 */
const FRAME = new BinaryWriter()
  .tag(3, WireType.LengthDelimited)
  .fork()
  .tag(2, WireType.LengthDelimited)
  .fork()
  .tag(1, WireType.LengthDelimited)
  .string("RSI Apollo Medivac")
  .tag(5, WireType.Varint)
  .int32(1)
  .tag(8, WireType.LengthDelimited)
  .fork()
  .join()
  .tag(10, WireType.LengthDelimited)
  .fork()
  .tag(2, WireType.LengthDelimited)
  .bytes(SHIELD_FACES)
  .join()
  .tag(11, WireType.Bit32)
  .float(0.875)
  .tag(13, WireType.LengthDelimited)
  .fork()
  .tag(6, WireType.Bit64)
  .double(62_000_123_456.25)
  .join()
  .join()
  .join()
  .tag(4, WireType.LengthDelimited)
  .fork()
  .tag(4, WireType.LengthDelimited)
  .fork()
  .tag(1, WireType.LengthDelimited)
  .string("KLWE_LaserRepeater_S4_100000000013")
  .tag(2, WireType.Varint)
  .int32(1)
  .join()
  .tag(4, WireType.LengthDelimited)
  .fork()
  .tag(1, WireType.LengthDelimited)
  .string("KLWE_LaserRepeater_S4_100000000014")
  .join()
  .join()
  .tag(9, WireType.LengthDelimited)
  .fork()
  .tag(19, WireType.Varint)
  .int64(32_000_000_000_000n)
  .tag(21, WireType.LengthDelimited)
  .bytes(new Uint8Array([0, 0, 0, 0]))
  .join()
  .finish();

test("gives each value with its path, its official name and its kind", () => {
  expect(readRawFrameFields(FRAME, TELEMETRY_STREAM_RESPONSE)).toEqual([
    {
      path: "3.2.1",
      name: "vehicle.state.name",
      kind: RawFrameFieldKind.Text,
      value: "RSI Apollo Medivac",
    },
    {
      path: "3.2.5",
      name: "vehicle.state.lights_enabled",
      kind: RawFrameFieldKind.Varint,
      value: "1",
    },
    {
      path: "3.2.8",
      name: "vehicle.state.flight",
      kind: RawFrameFieldKind.Empty,
      value: null,
    },
    {
      path: "3.2.10.2",
      name: "vehicle.state.shields.faces",
      kind: RawFrameFieldKind.PackedFloats,
      value: [1, 0.5],
    },
    {
      path: "3.2.11",
      name: "vehicle.state.health",
      kind: RawFrameFieldKind.Float,
      value: 0.875,
    },
    {
      path: "3.2.13.6",
      name: "vehicle.state.quantum_travel.remaining_distance_m",
      kind: RawFrameFieldKind.Double,
      value: 62_000_123_456.25,
    },
    {
      path: "4.4[0].1",
      name: "weapons.weapons[0].name",
      kind: RawFrameFieldKind.Text,
      value: "KLWE_LaserRepeater_S4_100000000013",
    },
    {
      path: "4.4[0].2",
      name: "weapons.weapons[0].is_powered",
      kind: RawFrameFieldKind.Varint,
      value: "1",
    },
    {
      path: "4.4[1].1",
      name: "weapons.weapons[1].name",
      kind: RawFrameFieldKind.Text,
      value: "KLWE_LaserRepeater_S4_100000000014",
    },
    {
      path: "9.19",
      name: null,
      kind: RawFrameFieldKind.Varint,
      value: "32000000000000",
    },
    {
      path: "9.21",
      name: null,
      kind: RawFrameFieldKind.Bytes,
      value: "AAAAAA==",
    },
  ]);
});

test("without the definition, no field has a name, and packed floats are bytes", () => {
  const fields = readRawFrameFields(FRAME);

  expect(fields.every((field) => field.name === null)).toBe(true);
  expect(fields).toContainEqual({
    path: "3.2.10.2",
    name: null,
    kind: RawFrameFieldKind.Bytes,
    value: "AACAPwAAAD8=",
  });
});

test("the label of a repeated field gets the index of the occurrence", () => {
  const labels: Readonly<Record<string, GrpcFrameFieldLabel>> = {
    "weapons.weapons.name": {
      capabilityId: CapabilityId.PlayerStatus,
      path: "weapons.weapons[].name",
    },
  };

  expect(
    findRawFrameFieldLabel(labels, { name: "weapons.weapons[1].name" }),
  ).toEqual({
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.weapons[1].name",
  });
  expect(
    findRawFrameFieldLabel(labels, { name: "weapons.weapons.name" }),
  ).toEqual({
    capabilityId: CapabilityId.PlayerStatus,
    path: "weapons.weapons[0].name",
  });
  expect(findRawFrameFieldLabel(labels, { name: null })).toBeNull();
});

test("a frame that is not a message gives an error", () => {
  expect(() => readRawFrameFields(new Uint8Array([0x00, 0x01]))).toThrow();
  expect(() => readRawFrameFields(new Uint8Array([0x0a, 0x05]))).toThrow();
});
