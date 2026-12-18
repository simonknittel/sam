import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { expect, test } from "vitest";
import { RawFrameFieldKind, readRawFrameFields } from "./rawFrameFields.js";

const SHIELD_FACES = new Uint8Array([0, 0, 128, 63, 0, 0, 0, 63]);

/**
 * A frame with each kind: a vehicle (3.2) with a name, empty flight
 * settings, packed floats and a double, two weapons (4.4) and bytes that are
 * neither a text nor a message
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
  .bytes(SHIELD_FACES)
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
  .tag(9, WireType.Varint)
  .int64(32_000_000_000_000n)
  .tag(11, WireType.LengthDelimited)
  .bytes(new Uint8Array([0, 0, 0, 0]))
  .join()
  .finish();

test("gives each value with its path and its kind", () => {
  expect(readRawFrameFields(FRAME, ["3.2.10"])).toEqual([
    {
      path: "3.2.1",
      kind: RawFrameFieldKind.Text,
      value: "RSI Apollo Medivac",
    },
    { path: "3.2.5", kind: RawFrameFieldKind.Varint, value: "1" },
    { path: "3.2.8", kind: RawFrameFieldKind.Empty, value: null },
    {
      path: "3.2.10",
      kind: RawFrameFieldKind.PackedFloats,
      value: [1, 0.5],
    },
    { path: "3.2.11", kind: RawFrameFieldKind.Float, value: 0.875 },
    {
      path: "3.2.13.6",
      kind: RawFrameFieldKind.Double,
      value: 62_000_123_456.25,
    },
    {
      path: "4.4[0].1",
      kind: RawFrameFieldKind.Text,
      value: "KLWE_LaserRepeater_S4_100000000013",
    },
    { path: "4.4[0].2", kind: RawFrameFieldKind.Varint, value: "1" },
    {
      path: "4.4[1].1",
      kind: RawFrameFieldKind.Text,
      value: "KLWE_LaserRepeater_S4_100000000014",
    },
    { path: "9.9", kind: RawFrameFieldKind.Varint, value: "32000000000000" },
    { path: "9.11", kind: RawFrameFieldKind.Bytes, value: "AAAAAA==" },
  ]);
});

test("without the path of the packed floats, the bytes are bytes", () => {
  expect(readRawFrameFields(FRAME)).toContainEqual({
    path: "3.2.10",
    kind: RawFrameFieldKind.Bytes,
    value: "AACAPwAAAD8=",
  });
});

test("a frame that is not a message gives an error", () => {
  expect(() => readRawFrameFields(new Uint8Array([0x00, 0x01]))).toThrow();
  expect(() => readRawFrameFields(new Uint8Array([0x0a, 0x05]))).toThrow();
});
