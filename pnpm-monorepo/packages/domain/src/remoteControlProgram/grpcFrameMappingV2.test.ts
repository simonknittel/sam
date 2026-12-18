import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { describe, expect, test } from "vitest";
import { CapabilityId } from "./catalog.js";
import { GRPC_FRAME_MAPPING_V2 } from "./grpcFrameMappingV2.js";
import { mapGrpcFrame, TrackedContractInFrame } from "./grpcFrameMappings.js";

/**
 * The cases of the shared test data are in `fixtures.test.ts`. These cases
 * have parts that the recordings do not have.
 */

type Writer = (writer: BinaryWriter) => BinaryWriter;

const message =
  (fieldNumber: number, ...fields: Writer[]): Writer =>
  (writer) => {
    writer.tag(fieldNumber, WireType.LengthDelimited).fork();
    for (const field of fields) field(writer);
    return writer.join();
  };

const varint =
  (fieldNumber: number, value: number | bigint): Writer =>
  (writer) =>
    writer.tag(fieldNumber, WireType.Varint).int64(value);

const float =
  (fieldNumber: number, value: number): Writer =>
  (writer) =>
    writer.tag(fieldNumber, WireType.Bit32).float(value);

const text =
  (fieldNumber: number, value: string): Writer =>
  (writer) =>
    writer.tag(fieldNumber, WireType.LengthDelimited).string(value);

const bytes =
  (fieldNumber: number, value: Uint8Array): Writer =>
  (writer) =>
    writer.tag(fieldNumber, WireType.LengthDelimited).bytes(value);

const toFrame = (...fields: Writer[]) => {
  const writer = new BinaryWriter();
  for (const field of fields) field(writer);
  return writer.finish();
};

const map = (...fields: Writer[]) =>
  mapGrpcFrame(GRPC_FRAME_MAPPING_V2, toFrame(...fields));

/** The vitals (6.1) with a maximum health of 100 */
const vitals = (heartRate = 72) =>
  message(1, message(1, float(2, 100)), float(7, heartRate));

const VITALS = {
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
  player_name: null,
  operator_mode: null,
};

const WALLET_BALANCE = {
  capability_id: CapabilityId.WalletBalance,
  capability_version: 1,
  value: { balance: 0 },
};

const PLAYER_STATUS_WITHOUT_PARTS = {
  vitals: null,
  vehicle: null,
  weapons: null,
  tracked_contract: null,
};

/** The vehicle (3.2) with the name (3.2.1) and the class name (3.2.2) */
const vehicle = (...fields: Writer[]) =>
  message(
    3,
    message(
      2,
      text(1, "RSI Apollo Medivac"),
      text(2, "RSI_Apollo_Medivac"),
      ...fields,
    ),
  );

const VEHICLE = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: null,
  speed: 0,
  hydrogen_fuel: 0,
  boost_capacity: 0,
  g_load: 0,
  altitude_above_ground: 0,
  countermeasures: null,
  power: { main: false, thrusters: false, weapons: false, shields: false },
  has_lights_on: false,
  is_landed: false,
  landing_gear: 0,
  doors: 0,
  master_mode: 0,
  shields: { total: 0, faces: [] },
  hull_health: 0,
  flight_settings: {
    is_coupled: false,
    has_gravity_compensation: false,
    has_g_safe: false,
    has_sticky_throttle: false,
    has_speed_limiter: false,
    has_advanced_hud: false,
    has_wind_compensation: false,
    has_light_amplification: false,
  },
  quantum_travel: {
    state: 0,
    spool: 0,
    calibration: 0,
    destination: null,
    time_to_arrival_seconds: null,
    distance_meters: null,
  },
};

/** The packed floats of the shield faces (3.2.10.2) */
const toPackedFloats = (values: readonly number[]) => {
  const packed = new Uint8Array(values.length * 4);
  const view = new DataView(packed.buffer);
  values.forEach((value, index) => view.setFloat32(index * 4, value, true));
  return packed;
};

test("names the packed floats of the shield faces for the raw frames", () => {
  expect(GRPC_FRAME_MAPPING_V2.packedFloatPaths).toEqual(["3.2.10.2"]);
});

test("a frame without parts gives no values", () => {
  expect(map()).toEqual({
    success: true,
    values: [],
    refusedFields: [],
    trackedContract: TrackedContractInFrame.None,
  });
});

test("a part of the player without the state gives only player_status", () => {
  expect(map(message(6))).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 2,
        value: PLAYER_STATUS_WITHOUT_PARTS,
      },
    ],
    refusedFields: [],
    trackedContract: TrackedContractInFrame.None,
  });
});

test("a field of the vitals outside of its schema makes only the vitals null", () => {
  expect(map(vehicle(), message(6, vitals(5_000), message(2)))).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 2,
        value: { ...PLAYER_STATUS_WITHOUT_PARTS, vehicle: VEHICLE },
      },
      WALLET_BALANCE,
    ],
    refusedFields: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.vitals.heart_rate",
      },
    ],
    trackedContract: TrackedContractInFrame.None,
  });
});

describe("a field of the vehicle outside of its schema makes only the vehicle null", () => {
  test.each([
    {
      description: "more shield faces than the limit",
      fields: [message(10, bytes(2, toPackedFloats(Array(17).fill(1))))],
      field: "value.vehicle.shields.faces",
    },
    {
      description: "a hull health above 1",
      fields: [float(11, 1.5)],
      field: "value.vehicle.hull_health",
    },
    {
      description: "a destination of the quantum travel without a name",
      fields: [message(13, message(4, text(1, "RestStop_Nyx_Example_001")))],
      field: "value.vehicle.quantum_travel.destination.name",
    },
  ])("$description", ({ fields, field }) => {
    expect(map(vehicle(...fields), message(6, vitals()))).toEqual({
      success: true,
      values: [
        {
          capability_id: CapabilityId.PlayerStatus,
          capability_version: 2,
          value: { ...PLAYER_STATUS_WITHOUT_PARTS, vitals: VITALS },
        },
      ],
      refusedFields: [{ capabilityId: CapabilityId.PlayerStatus, field }],
      trackedContract: TrackedContractInFrame.None,
    });
  });
});

test("a weapon without a name makes only the weapons null", () => {
  expect(
    map(
      message(4, message(4, text(1, "KLWE_LaserRepeater_S4_100")), message(4)),
      message(6, vitals()),
    ),
  ).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: 2,
        value: { ...PLAYER_STATUS_WITHOUT_PARTS, vitals: VITALS },
      },
    ],
    refusedFields: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.weapons.weapons.1.name",
      },
    ],
    trackedContract: TrackedContractInFrame.None,
  });
});

describe("the tracked contract", () => {
  const withContract = (...fields: Writer[]) =>
    map(message(6, message(2, message(7, ...fields))));

  const toPlayerStatus = (trackedContract: unknown) => ({
    capability_id: CapabilityId.PlayerStatus,
    capability_version: 2,
    value: {
      ...PLAYER_STATUS_WITHOUT_PARTS,
      tracked_contract: trackedContract,
    },
  });

  test("with its details", () => {
    expect(
      withContract(
        varint(1, 1),
        message(
          2,
          text(1, "6f1c2b8e-3d4a-4e5f-9a0b-1c2d3e4f5a6b"),
          text(2, "Example Delivery Contract"),
          text(3, "Example Shipping Company"),
        ),
      ),
    ).toEqual({
      success: true,
      values: [
        toPlayerStatus({
          id: "6f1c2b8e-3d4a-4e5f-9a0b-1c2d3e4f5a6b",
          title: "Example Delivery Contract",
          giver: "Example Shipping Company",
          objective: null,
        }),
        WALLET_BALANCE,
      ],
      refusedFields: [],
      trackedContract: TrackedContractInFrame.Details,
    });
  });

  test("with details outside of the schema: null, and the frame has the details", () => {
    expect(
      withContract(
        varint(1, 1),
        message(2, text(1, "6f1c2b8e-3d4a-4e5f-9a0b-1c2d3e4f5a6b")),
      ),
    ).toEqual({
      success: true,
      values: [toPlayerStatus(null), WALLET_BALANCE],
      refusedFields: [
        {
          capabilityId: CapabilityId.PlayerStatus,
          field: "value.tracked_contract.title",
        },
      ],
      trackedContract: TrackedContractInFrame.Details,
    });
  });

  test("without its details", () => {
    expect(withContract(varint(1, 1))).toMatchObject({
      values: [toPlayerStatus(null), WALLET_BALANCE],
      trackedContract: TrackedContractInFrame.WithoutDetails,
    });
  });

  test("an empty part of the contract is no tracked contract", () => {
    expect(withContract()).toMatchObject({
      values: [toPlayerStatus(null), WALLET_BALANCE],
      trackedContract: TrackedContractInFrame.None,
    });
  });
});

describe("the location", () => {
  const withLocation = (...fields: Writer[]) =>
    map(message(6, message(2, message(6, ...fields))));

  test("without a level gives no location", () => {
    expect(withLocation(varint(3, 1))).toMatchObject({
      values: [{ capability_id: CapabilityId.PlayerStatus }, WALLET_BALANCE],
      refusedFields: [
        { capabilityId: CapabilityId.Location, field: "value.locations" },
      ],
    });
  });

  test("a jurisdiction outside of its schema makes only the jurisdiction null", () => {
    expect(
      withLocation(
        message(1, text(1, "NyxSolarSystem"), text(2, "Nyx System")),
        message(2, text(1, "UnclaimedSpace")),
      ),
    ).toMatchObject({
      values: [
        { capability_id: CapabilityId.PlayerStatus },
        WALLET_BALANCE,
        {
          capability_id: CapabilityId.Location,
          capability_version: 1,
          value: {
            locations: [{ id: "NyxSolarSystem", name: "Nyx System" }],
            jurisdiction: null,
            is_armistice_zone: false,
          },
        },
      ],
      refusedFields: [
        {
          capabilityId: CapabilityId.Location,
          field: "value.jurisdiction.name",
        },
      ],
    });
  });
});

test("a debug info outside of its schema makes only the debug info null", () => {
  expect(
    map(message(9, varint(1, 3), message(5, varint(9, 2n ** 53n + 2n)))),
  ).toEqual({
    success: true,
    values: [
      {
        capability_id: CapabilityId.GameSession,
        capability_version: 1,
        value: { state: 3, game_mode: null, debug: null },
      },
    ],
    refusedFields: [
      {
        capabilityId: CapabilityId.GameSession,
        field: "value.debug.universe_time",
      },
    ],
    trackedContract: TrackedContractInFrame.None,
  });
});

test("a frame that does not decode gives an error without values", () => {
  expect(map(varint(6, 4_970_074))).toEqual({
    success: false,
    reason: "The field 6 has the wire type 0, not 2",
  });
  expect(
    map(
      vehicle(message(10, bytes(2, new Uint8Array([0, 0, 128])))),
      message(6),
    ),
  ).toEqual({
    success: false,
    reason:
      "The packed floats of the field 3.2.10.2 have 3 bytes, not a multiple of 4",
  });
  expect(
    map(vehicle(message(13, float(6, 62_000_123_456.25))), message(6)),
  ).toEqual({
    success: false,
    reason: "The field 3.2.13.6 has the wire type 5, not 1",
  });
});
