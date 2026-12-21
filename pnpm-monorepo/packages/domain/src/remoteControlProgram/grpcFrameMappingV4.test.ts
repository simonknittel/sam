import { BinaryWriter, WireType } from "@bufbuild/protobuf/wire";
import { describe, expect, test } from "vitest";
import { CapabilityId } from "./catalog.js";
import { GameEventType } from "./gameTelemetryEnums.js";
import { GRPC_FRAME_MAPPING_V4 } from "./grpcFrameMappingV4.js";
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
  mapGrpcFrame(GRPC_FRAME_MAPPING_V4, toFrame(...fields));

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
  intoxication_level: 0,
  locomotion: 0,
  crew_role: 0,
  seat_name: null,
  outside_temperature: 0,
  has_breathable_air: false,
  ambient_radiation_rate: 0,
  player_name: null,
  operator_mode: null,
  crime_stat: 0,
};

const PLAYER_STATUS_WITHOUT_PARTS = {
  vitals: null,
  vehicle: null,
  weapons: null,
  tracked_contract: null,
  last_life_event: null,
};

const toPlayerStatus = (value: object) => ({
  capability_id: CapabilityId.PlayerStatus,
  capability_version: 4,
  value: { ...PLAYER_STATUS_WITHOUT_PARTS, ...value },
});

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

const FLIGHT_SETTING_OFF = { is_enabled: false, is_active: false };

/** A vehicle without the optional parts: the game gives no values of them */
const VEHICLE = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: null,
  type: 0,
  speed: 0,
  vertical_speed: 0,
  heading: 0,
  hydrogen_fuel: null,
  quantum_fuel: null,
  boost: { is_engaged: false, output: 0, reserves: 0, is_critical: false },
  g_load: null,
  g_load_peak: null,
  altitude_above_ground: null,
  altitude_above_sea_level: null,
  atmospheric_density: 0,
  countermeasures: null,
  power: null,
  has_lights_on: false,
  is_landed: false,
  landing_gear: null,
  vtol: null,
  transformation: null,
  doors: null,
  annunciators: null,
  master_mode: null,
  shields: null,
  hull_health: null,
  flight_settings: {
    coupled: FLIGHT_SETTING_OFF,
    esp: FLIGHT_SETTING_OFF,
    gravity_compensation: FLIGHT_SETTING_OFF,
    g_safe: FLIGHT_SETTING_OFF,
    cruise_control: FLIGHT_SETTING_OFF,
    speed_limiter: FLIGHT_SETTING_OFF,
    proximity_assist: FLIGHT_SETTING_OFF,
    landing_proximity_assist: FLIGHT_SETTING_OFF,
    stability_assist: FLIGHT_SETTING_OFF,
    ifcs_core: FLIGHT_SETTING_OFF,
    wind_compensation: FLIGHT_SETTING_OFF,
    command_behaviour: FLIGHT_SETTING_OFF,
    has_spacebrake_boost: false,
    has_g_safe_off_while_boosting: false,
    has_advanced_hud_scm: false,
    has_advanced_hud_nav: false,
    has_advanced_hud_labels: false,
    has_course_prediction: false,
    has_light_amplification: false,
  },
  quantum_travel: null,
};

/** The packed floats of the shield faces (3.2.10.2) */
const toPackedFloats = (values: readonly number[]) => {
  const packed = new Uint8Array(values.length * 4);
  const view = new DataView(packed.buffer);
  values.forEach((value, index) => view.setFloat32(index * 4, value, true));
  return packed;
};

const RESULT = {
  success: true,
  refusedFields: [],
  trackedContract: TrackedContractInFrame.None,
  lifeEvent: null,
  hasPlayer: true,
};

test("a frame without parts gives no values", () => {
  expect(map()).toEqual({ ...RESULT, values: [], hasPlayer: false });
});

test("a part of the actor without the state gives only player_status", () => {
  expect(map(message(6))).toEqual({
    ...RESULT,
    values: [toPlayerStatus({})],
  });
});

test("a balance of 0 gives no wallet_balance: the game does not know it yet", () => {
  expect(map(message(6, message(2, varint(1, 1))))).toEqual({
    ...RESULT,
    values: [toPlayerStatus({})],
  });
  expect(map(message(6, message(2, varint(4, 123_456))))).toMatchObject({
    values: [
      toPlayerStatus({}),
      {
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        value: { balance: 123_456 },
      },
    ],
  });
});

describe("the vehicle", () => {
  const withVehicle = (...fields: Writer[]) =>
    map(vehicle(...fields), message(6, vitals()));

  test("without shields, hull, doors and other optional parts has null for them", () => {
    expect(withVehicle()).toEqual({
      ...RESULT,
      values: [toPlayerStatus({ vitals: VITALS, vehicle: VEHICLE })],
    });
  });

  // The instruments are 3.2.8.3, and the power of the thrusters is 3.2.9.2
  test.each([
    { name: "without power of the thrusters", hasPower: false, fuel: null },
    { name: "with power of the thrusters", hasPower: true, fuel: 0 },
  ])("without a hydrogen fuel $name", ({ hasPower, fuel }) => {
    const power = [varint(1, 1), ...(hasPower ? [varint(2, 1)] : [])];

    expect(withVehicle(message(9, ...power))).toMatchObject({
      values: [{ value: { vehicle: { hydrogen_fuel: fuel } } }],
    });
  });

  test("with empty shields and a hull of 0 has the values 0", () => {
    expect(withVehicle(message(10), float(11, 0))).toMatchObject({
      values: [
        toPlayerStatus({
          vitals: VITALS,
          vehicle: {
            ...VEHICLE,
            shields: { total: 0, faces: [] },
            hull_health: 0,
          },
        }),
      ],
    });
  });

  test("has no altitude from 1,000,000 m: the game has no ground", () => {
    expect(
      withVehicle(message(8, message(3, float(6, 1_250.5), float(7, 3.4e38)))),
    ).toMatchObject({
      values: [
        toPlayerStatus({
          vitals: VITALS,
          vehicle: {
            ...VEHICLE,
            altitude_above_ground: null,
            altitude_above_sea_level: 1_250.5,
          },
        }),
      ],
    });
  });

  test("has the two flags of a flight setting, and the shields have power only with generators and emitters", () => {
    const result = withVehicle(
      message(8, message(2, message(4, varint(1, 1)))),
      message(9, varint(1, 1), varint(8, 1)),
    );

    expect(result).toMatchObject({
      values: [
        toPlayerStatus({
          vitals: VITALS,
          vehicle: {
            ...VEHICLE,
            power: {
              main: true,
              thrusters: false,
              weapons: false,
              shields: false,
              coolers: false,
              life_support: false,
              gravity_generators: false,
              sensors: false,
            },
            flight_settings: {
              ...VEHICLE.flight_settings,
              g_safe: { is_enabled: true, is_active: false },
            },
          },
        }),
      ],
    });
  });
});

test("a field of the vitals outside of its schema makes only the vitals null", () => {
  expect(map(vehicle(), message(6, vitals(5_000), message(2)))).toEqual({
    ...RESULT,
    values: [toPlayerStatus({ vehicle: VEHICLE })],
    refusedFields: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.vitals.heart_rate",
        issueCode: "too_big",
      },
    ],
  });
});

describe("a field of the vehicle outside of its schema makes only the vehicle null", () => {
  test.each([
    {
      description: "more shield faces than the limit",
      fields: [message(10, bytes(2, toPackedFloats(Array(17).fill(1))))],
      field: "value.vehicle.shields.faces",
      issueCode: "too_big",
    },
    {
      description: "a hull health above 1",
      fields: [float(11, 1.5)],
      field: "value.vehicle.hull_health",
      issueCode: "too_big",
    },
    {
      description: "a destination of the quantum travel without a name",
      fields: [message(13, message(4, text(1, "RestStop_Nyx_Example_001")))],
      field: "value.vehicle.quantum_travel.destination.name",
      issueCode: "too_small",
    },
  ])("$description", ({ fields, field, issueCode }) => {
    expect(map(vehicle(...fields), message(6, vitals()))).toEqual({
      ...RESULT,
      values: [toPlayerStatus({ vitals: VITALS })],
      refusedFields: [
        { capabilityId: CapabilityId.PlayerStatus, field, issueCode },
      ],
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
    ...RESULT,
    values: [toPlayerStatus({ vitals: VITALS })],
    refusedFields: [
      {
        capabilityId: CapabilityId.PlayerStatus,
        field: "value.weapons.weapons.1.name",
        issueCode: "too_small",
      },
    ],
  });
});

describe("the tracked contract", () => {
  const withContract = (...fields: Writer[]) =>
    map(message(6, message(2, message(7, ...fields))));

  test("with its details", () => {
    expect(
      withContract(
        varint(1, 2),
        message(
          2,
          text(2, "Example Delivery Contract"),
          message(4, text(1, "Deliver 3/5 boxes to Example Station")),
          varint(5, 1),
          varint(6, 3),
          varint(7, 1_800_000_000_000n),
        ),
      ),
    ).toEqual({
      ...RESULT,
      values: [
        toPlayerStatus({
          tracked_contract: {
            id: null,
            title: "Example Delivery Contract",
            giver: null,
            objective: "Deliver 3/5 boxes to Example Station",
            objectives_completed: 1,
            objectives_total: 3,
            ends_at: 1_800_000_000_000,
          },
        }),
      ],
      trackedContract: TrackedContractInFrame.Details,
    });
  });

  test("without a title: the contract stays, with the title null", () => {
    expect(
      withContract(
        varint(1, 1),
        message(
          2,
          message(4, text(1, "Deliver 3/5 boxes to Example Station")),
          varint(6, 3),
        ),
      ),
    ).toEqual({
      ...RESULT,
      values: [
        toPlayerStatus({
          tracked_contract: {
            id: null,
            title: null,
            giver: null,
            objective: "Deliver 3/5 boxes to Example Station",
            objectives_completed: 0,
            objectives_total: 3,
            ends_at: null,
          },
        }),
      ],
      trackedContract: TrackedContractInFrame.Details,
    });
  });

  test("with details outside of the schema: null, and the frame has the details", () => {
    expect(
      withContract(varint(1, 1), message(2, text(2, "Example\0Contract"))),
    ).toEqual({
      ...RESULT,
      values: [toPlayerStatus({})],
      refusedFields: [
        {
          capabilityId: CapabilityId.PlayerStatus,
          field: "value.tracked_contract.title",
          issueCode: "custom",
        },
      ],
      trackedContract: TrackedContractInFrame.Details,
    });
  });

  test.each([1, 2, 7])("without its details in the revision %i", (revision) => {
    expect(withContract(varint(1, revision))).toMatchObject({
      values: [toPlayerStatus({})],
      trackedContract: TrackedContractInFrame.WithoutDetails,
    });
  });

  test("the revision 0 is no tracked contract", () => {
    expect(
      withContract(message(2, text(2, "Example Delivery Contract"))),
    ).toMatchObject({
      values: [toPlayerStatus({})],
      trackedContract: TrackedContractInFrame.None,
    });
  });
});

describe("the location", () => {
  const withLocation = (...fields: Writer[]) =>
    map(message(6, message(2, message(6, ...fields))));

  test("with an empty hierarchy gives no location: the game does not know it yet", () => {
    expect(withLocation(varint(3, 1))).toEqual({
      ...RESULT,
      values: [toPlayerStatus({})],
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
        toPlayerStatus({}),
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
          issueCode: "too_small",
        },
      ],
    });
  });
});

describe("the life events", () => {
  const withEvents = (...types: GameEventType[]) =>
    map(message(5, ...types.map((type) => message(1, varint(1, type)))));

  test("the last life event of the frame counts", () => {
    expect(
      withEvents(
        GameEventType.ActorDowned,
        GameEventType.ActorDead,
        GameEventType.ActorLeaveSeat,
      ),
    ).toEqual({
      ...RESULT,
      values: [],
      lifeEvent: GameEventType.ActorDead,
      hasPlayer: false,
    });
  });

  test("the seat events are no life events", () => {
    expect(
      withEvents(GameEventType.ActorEnterSeat, GameEventType.ActorLeaveSeat),
    ).toEqual({ ...RESULT, values: [], hasPlayer: false });
  });
});

test("a debug info outside of its schema makes only the debug info null", () => {
  expect(
    map(message(9, varint(1, 3), message(5, varint(9, 2n ** 53n + 2n)))),
  ).toEqual({
    ...RESULT,
    hasPlayer: false,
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
        issueCode: "too_big",
      },
    ],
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

test("a frame with more than 256 entries of a repeated field does not decode", () => {
  // The two parts of the weapons (4) merge, thus their weapons (4.4) add up
  const weapons = (count: number) =>
    message(4, ...Array.from({ length: count }, () => message(4)));

  expect(map(weapons(200), weapons(57))).toEqual({
    success: false,
    reason: "The repeated field 4.4 has more than 256 entries",
  });
});
