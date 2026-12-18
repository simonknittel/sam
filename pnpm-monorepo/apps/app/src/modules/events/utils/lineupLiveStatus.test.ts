import { CurrentStateStatus } from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  ConnectorId,
  GameDoors,
  GameLandingGear,
  GameLocomotion,
  GameMasterMode,
  GameQuantumTravelState,
  PLAYER_STATUS_CAPABILITY,
  type PlayerStatusValue,
  type PlayerVitals,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  getCountermeasureSeverities,
  getPersonSeverity,
  getPlayerStatusParts,
  getShipSeverity,
  getShipValueSeverities,
  getVitalSeverities,
  isDead,
  LiveStatusSeverity,
  type VitalSeverities,
} from "./lineupLiveStatus";

/** The values of a player on foot in a hangar (made-up values) */
const HEALTHY_VITALS: PlayerVitals = {
  health: { current: 99.85, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 73.69, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 72,
  gravity: 1,
  pressure: 1,
  locomotion: GameLocomotion.OnFoot,
  crew_role: 0,
  seat_name: null,
  outside_temperature: 21,
  has_breathable_air: true,
  player_name: "TestPilot",
  operator_mode: null,
};

const HEALTHY_SEVERITIES: VitalSeverities = {
  health: LiveStatusSeverity.None,
  oxygen: LiveStatusSeverity.None,
  hunger: LiveStatusSeverity.None,
  thirst: LiveStatusSeverity.None,
  bodyTemperature: LiveStatusSeverity.None,
  heartRate: LiveStatusSeverity.None,
  breathableAir: LiveStatusSeverity.None,
};

interface VitalsCase {
  readonly name: string;
  readonly change: Partial<PlayerVitals>;
  /** The severities of the popover that are not None */
  readonly severities: Partial<VitalSeverities>;
  /** The severity of the person icon */
  readonly person: LiveStatusSeverity;
}

/**
 * The hunger and the thirst have the same limits: in the popover below 40
 * yellow, below 25 orange, below 10 red, and on the person icon below 25
 * yellow, below 10 orange
 */
const SUPPLY_LIMITS: readonly (readonly [
  current: number,
  severity: LiveStatusSeverity,
  person: LiveStatusSeverity,
])[] = [
  [40, LiveStatusSeverity.None, LiveStatusSeverity.None],
  [39.9, LiveStatusSeverity.Low, LiveStatusSeverity.None],
  [25, LiveStatusSeverity.Low, LiveStatusSeverity.None],
  [24.9, LiveStatusSeverity.Medium, LiveStatusSeverity.Low],
  [10, LiveStatusSeverity.Medium, LiveStatusSeverity.Low],
  [9.9, LiveStatusSeverity.High, LiveStatusSeverity.Medium],
];

const SUPPLY_CASES = SUPPLY_LIMITS.flatMap(
  ([current, severity, person]): VitalsCase[] => {
    const stat = { current, maximum: 100 };

    return [
      {
        name: `hunger ${current}`,
        change: { hunger: stat },
        severities: { hunger: severity },
        person,
      },
      {
        name: `thirst ${current}`,
        change: { thirst: stat },
        severities: { thirst: severity },
        person,
      },
    ];
  },
);

/** Each limit of each value, with the severity of the value and of the person icon */
describe("the severities of the vitals", () => {
  test.each<VitalsCase>([
    {
      name: "healthy",
      change: {},
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "health 70",
      change: { health: { current: 70, maximum: 100 } },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "health below 70",
      change: { health: { current: 69.9, maximum: 100 } },
      severities: { health: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "health 30",
      change: { health: { current: 30, maximum: 100 } },
      severities: { health: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "health below 30",
      change: { health: { current: 29.9, maximum: 100 } },
      severities: { health: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "health just above 0",
      change: { health: { current: 0.1, maximum: 100 } },
      severities: { health: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "health 0 without a maximum",
      change: { health: { current: 0, maximum: 0 } },
      severities: { health: LiveStatusSeverity.High },
      person: LiveStatusSeverity.High,
    },
    {
      name: "health 80 without a maximum",
      change: { health: { current: 80, maximum: 0 } },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    // An injury reduces the maximum: the severity uses the full health of 100
    {
      name: "health 50 of a maximum of 50",
      change: { health: { current: 50, maximum: 50 } },
      severities: { health: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "health 20 of a maximum of 50",
      change: { health: { current: 20, maximum: 50 } },
      severities: { health: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "oxygen at 30 %",
      change: { oxygen: { current: 0.3, maximum: 1 } },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "oxygen below 30 %",
      change: { oxygen: { current: 0.29, maximum: 1 } },
      severities: { oxygen: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "oxygen without a maximum",
      change: { oxygen: { current: 0, maximum: 0 } },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "body temperature at 35 °C",
      change: { body_temperature: 35 },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "body temperature below 35 °C",
      change: { body_temperature: 34.9 },
      severities: { bodyTemperature: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "body temperature at 39 °C",
      change: { body_temperature: 39 },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "body temperature above 39 °C",
      change: { body_temperature: 39.1 },
      severities: { bodyTemperature: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    // The pulse has no effect on the person icon. The popover shows it
    // without decimals, and the limits compare the shown value.
    {
      name: "pulse 89.4 (shown as 89)",
      change: { heart_rate: 89.4 },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "pulse 89.5 (shown as 90)",
      change: { heart_rate: 89.5 },
      severities: { heartRate: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.None,
    },
    {
      name: "pulse 169.4 (shown as 169)",
      change: { heart_rate: 169.4 },
      severities: { heartRate: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.None,
    },
    {
      name: "pulse 169.5 (shown as 170)",
      change: { heart_rate: 169.5 },
      severities: { heartRate: LiveStatusSeverity.High },
      person: LiveStatusSeverity.None,
    },
    // The breathable air has no effect on the person icon
    {
      name: "no breathable air",
      change: { has_breathable_air: false },
      severities: { breathableAir: LiveStatusSeverity.High },
      person: LiveStatusSeverity.None,
    },
    ...SUPPLY_CASES,
    // The popover shows the hunger and the thirst with one decimal
    {
      name: "thirst 9.96 (shown as 10)",
      change: { thirst: { current: 9.96, maximum: 100 } },
      severities: { thirst: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.Low,
    },
    // A missing value has the maximum 0 (proto3 omits it)
    {
      name: "hunger without a maximum",
      change: { hunger: { current: 0, maximum: 0 } },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "critical health with low oxygen",
      change: {
        health: { current: 10, maximum: 100 },
        oxygen: { current: 0.1, maximum: 1 },
      },
      severities: {
        health: LiveStatusSeverity.Medium,
        oxygen: LiveStatusSeverity.Low,
      },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "dead with low oxygen",
      change: {
        health: { current: 0, maximum: 100 },
        oxygen: { current: 0, maximum: 1 },
      },
      severities: {
        health: LiveStatusSeverity.High,
        oxygen: LiveStatusSeverity.Low,
      },
      person: LiveStatusSeverity.High,
    },
  ])("$name", ({ change, severities, person }) => {
    const vitals = { ...HEALTHY_VITALS, ...change };

    expect(getVitalSeverities(vitals)).toEqual({
      ...HEALTHY_SEVERITIES,
      ...severities,
    });
    expect(getPersonSeverity(vitals)).toBe(person);
  });
});

/** The examples of the owner for the person icon, at a health of 100 */
describe("the person icon", () => {
  test.each([
    {
      name: "thirst 15 gives yellow",
      change: { thirst: { current: 15, maximum: 100 } },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "hunger 5 gives orange",
      change: { hunger: { current: 5, maximum: 100 } },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "thirst 30 gives green",
      change: { thirst: { current: 30, maximum: 100 } },
      person: LiveStatusSeverity.None,
    },
    {
      name: "health 0 gives dead",
      change: { health: { current: 0, maximum: 100 } },
      person: LiveStatusSeverity.High,
    },
  ] satisfies Omit<VitalsCase, "severities">[])(
    "$name",
    ({ change, person }) => {
      const vitals = {
        ...HEALTHY_VITALS,
        health: { current: 100, maximum: 100 },
        ...change,
      };

      expect(getPersonSeverity(vitals)).toBe(person);
    },
  );

  test("only a health of 0 is dead", () => {
    expect(
      isDead({ ...HEALTHY_VITALS, health: { current: 0, maximum: 100 } }),
    ).toBe(true);
    expect(
      isDead({ ...HEALTHY_VITALS, health: { current: 0.1, maximum: 100 } }),
    ).toBe(false);
    expect(
      isDead({
        ...HEALTHY_VITALS,
        health: { current: 100, maximum: 100 },
        hunger: { current: 0, maximum: 100 },
      }),
    ).toBe(false);
  });
});

/** The pilot seat of an RSI Apollo Medivac in flight (made-up values) */
const FLYING_VEHICLE: VehicleStatus = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: "Roberts Space Industries",
  speed: 212,
  hydrogen_fuel: 0.94,
  boost_capacity: 0.5,
  g_load: 1.2,
  altitude_above_ground: null,
  countermeasures: { decoys: 50, noise: 24 },
  power: { main: true, thrusters: true, weapons: true, shields: true },
  has_lights_on: false,
  is_landed: false,
  landing_gear: GameLandingGear.Up,
  doors: GameDoors.Closed,
  master_mode: GameMasterMode.Scm,
  shields: { total: 1, faces: [1] },
  hull_health: 1,
  flight_settings: {
    is_coupled: true,
    has_gravity_compensation: true,
    has_g_safe: true,
    has_sticky_throttle: false,
    has_speed_limiter: true,
    has_advanced_hud: true,
    has_wind_compensation: true,
    has_light_amplification: false,
  },
  quantum_travel: {
    state: GameQuantumTravelState.Idle,
    spool: 0,
    calibration: 0,
    destination: null,
    time_to_arrival_seconds: null,
    distance_meters: null,
  },
};

describe("the severities of the countermeasures", () => {
  test.each([
    { count: 0, severity: LiveStatusSeverity.High },
    { count: 1, severity: LiveStatusSeverity.Low },
    { count: 2, severity: LiveStatusSeverity.Low },
    { count: 3, severity: LiveStatusSeverity.None },
  ])("$count decoys and noise", ({ count, severity }) => {
    expect(
      getCountermeasureSeverities({ decoys: count, noise: count }),
    ).toEqual({ decoys: severity, noise: severity });
  });

  // The ship icon is yellow only when one kind is used up
  test.each([
    {
      name: "decoys and noise left",
      countermeasures: { decoys: 1, noise: 1 },
      ship: LiveStatusSeverity.None,
    },
    {
      name: "no decoys left",
      countermeasures: { decoys: 0, noise: 24 },
      ship: LiveStatusSeverity.Low,
    },
    {
      name: "no noise left",
      countermeasures: { decoys: 50, noise: 0 },
      ship: LiveStatusSeverity.Low,
    },
  ])("the ship icon with $name", ({ countermeasures, ship }) => {
    expect(getShipSeverity({ ...FLYING_VEHICLE, countermeasures })).toBe(ship);
  });

  test("a seat without countermeasures gives the ship icon of the hull and the shields", () => {
    expect(getShipSeverity({ ...FLYING_VEHICLE, countermeasures: null })).toBe(
      LiveStatusSeverity.None,
    );
  });
});

describe("the severities of the hull and of the shields", () => {
  test.each([
    { ratio: 1, severity: LiveStatusSeverity.None },
    { ratio: 0.696, severity: LiveStatusSeverity.None },
    { ratio: 0.69, severity: LiveStatusSeverity.Low },
    { ratio: 0.3, severity: LiveStatusSeverity.Low },
    { ratio: 0.29, severity: LiveStatusSeverity.Medium },
    { ratio: 0.004, severity: LiveStatusSeverity.High },
    { ratio: 0, severity: LiveStatusSeverity.High },
  ])("a ratio of $ratio", ({ ratio, severity }) => {
    const vehicle = {
      ...FLYING_VEHICLE,
      hull_health: ratio,
      shields: { total: ratio, faces: [ratio] },
    };

    expect(getShipValueSeverities(vehicle)).toEqual({
      hullHealth: severity,
      shields: severity,
    });
    // The hull gives the icon its severity
    expect(getShipSeverity({ ...FLYING_VEHICLE, hull_health: ratio })).toBe(
      severity,
    );
  });

  test.each([
    { ratio: 1, ship: LiveStatusSeverity.None },
    { ratio: 0.69, ship: LiveStatusSeverity.Low },
    { ratio: 0.29, ship: LiveStatusSeverity.Low },
    { ratio: 0, ship: LiveStatusSeverity.Low },
  ])(
    "shields of $ratio make the ship icon at most yellow",
    ({ ratio, ship }) => {
      expect(
        getShipSeverity({
          ...FLYING_VEHICLE,
          shields: { total: ratio, faces: [ratio] },
        }),
      ).toBe(ship);
    },
  );

  test("shields without power are yellow, for example in NAV mode", () => {
    const vehicle = {
      ...FLYING_VEHICLE,
      power: { ...FLYING_VEHICLE.power, shields: false },
      shields: { total: 0, faces: [] },
    };

    expect(getShipValueSeverities(vehicle).shields).toBe(
      LiveStatusSeverity.Low,
    );
    expect(getShipSeverity(vehicle)).toBe(LiveStatusSeverity.Low);
  });

  test("the ship icon has the worst severity", () => {
    expect(
      getShipSeverity({
        ...FLYING_VEHICLE,
        hull_health: 0.5,
        countermeasures: { decoys: 0, noise: 0 },
      }),
    ).toBe(LiveStatusSeverity.Low);
    expect(
      getShipSeverity({
        ...FLYING_VEHICLE,
        hull_health: 0.1,
        shields: { total: 0, faces: [0] },
        countermeasures: { decoys: 0, noise: 0 },
      }),
    ).toBe(LiveStatusSeverity.Medium);
  });
});

describe("the person and the ship of one player_status", () => {
  const RECEIVED_AT = new Date("2026-11-29T18:00:00.000Z");

  const createView = (
    status: CurrentStateStatus.Stale | CurrentStateStatus.Current,
    value: PlayerStatusValue,
  ) =>
    ({
      status,
      state: {
        capability_id: CapabilityId.PlayerStatus,
        capability_version: PLAYER_STATUS_CAPABILITY.version,
        value,
        observed_at: RECEIVED_AT.toISOString(),
        game_environment: "LIVE",
        game_build: null,
        owner_id: "owner",
        connector_id: ConnectorId.Grpc,
        received_at: RECEIVED_AT.toISOString(),
      },
      receivedAt: RECEIVED_AT,
    }) as const;

  // An empty part shows like a state without a value
  test("an empty part has no value", () => {
    expect(
      getPlayerStatusParts(
        createView(CurrentStateStatus.Current, {
          vitals: HEALTHY_VITALS,
          vehicle: null,
          weapons: null,
          tracked_contract: null,
        }),
      ),
    ).toEqual({
      vitals: { status: CurrentStateStatus.Current, value: HEALTHY_VITALS },
      vehicle: { status: CurrentStateStatus.NoValue, value: null },
    });
    expect(
      getPlayerStatusParts(
        createView(CurrentStateStatus.Stale, {
          vitals: null,
          vehicle: FLYING_VEHICLE,
          weapons: null,
          tracked_contract: null,
        }),
      ),
    ).toEqual({
      vitals: { status: CurrentStateStatus.NoValue, value: null },
      vehicle: { status: CurrentStateStatus.Stale, value: FLYING_VEHICLE },
    });
  });

  test("a state without a value gives its status to both parts", () => {
    const part = { status: CurrentStateStatus.NotShared, value: null };

    expect(
      getPlayerStatusParts({
        status: CurrentStateStatus.NotShared,
        state: null,
      }),
    ).toEqual({ vitals: part, vehicle: part });
  });
});
