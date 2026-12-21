import {
  CurrentStateStatus,
  getNewestView,
  type PresenceStateViews,
} from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  ConnectorId,
  GAME_SESSION_CAPABILITY,
  GameDeploymentState,
  GameEventType,
  GameLocomotion,
  GameMasterMode,
  GameQuantumTravelState,
  GameSessionState,
  GameVehicleType,
  LOCATION_CAPABILITY,
  PLAYER_STATUS_CAPABILITY,
  type LifeEvent,
  type LocationValue,
  type PlayerStatusValue,
  type PlayerVitals,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  getCountermeasureSeverities,
  getLifeState,
  getLineupStatus,
  getPersonSeverity,
  getShipSeverity,
  getShipValueSeverities,
  getVitalSeverities,
  LifeState,
  LiveStatusSeverity,
  type VitalSeverities,
} from "./liveStatus";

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
  intoxication_level: 0,
  locomotion: GameLocomotion.OnFoot,
  crew_role: 0,
  seat_name: null,
  outside_temperature: 21,
  has_breathable_air: true,
  ambient_radiation_rate: 0,
  player_name: "TestPilot",
  operator_mode: null,
  crime_stat: 0,
};

const HEALTHY_SEVERITIES: VitalSeverities = {
  health: LiveStatusSeverity.None,
  oxygen: LiveStatusSeverity.None,
  hunger: LiveStatusSeverity.None,
  thirst: LiveStatusSeverity.None,
  bodyTemperature: LiveStatusSeverity.None,
  heartRate: LiveStatusSeverity.None,
  outsideTemperature: LiveStatusSeverity.None,
  radiation: LiveStatusSeverity.None,
  breathableAir: LiveStatusSeverity.None,
  crimeStat: LiveStatusSeverity.None,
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

/**
 * The official limits of the health and of the oxygen (in percent): at 50
 * yellow, at 25 orange, at 10 red. The limits compare the shown value.
 */
const VITALS_LIMITS: readonly (readonly [
  percent: number,
  severity: LiveStatusSeverity,
])[] = [
  [50.1, LiveStatusSeverity.None],
  [50, LiveStatusSeverity.Low],
  [25.1, LiveStatusSeverity.Low],
  [25, LiveStatusSeverity.Medium],
  [10.1, LiveStatusSeverity.Medium],
  [10, LiveStatusSeverity.High],
  [0, LiveStatusSeverity.High],
];

const HEALTH_AND_OXYGEN_CASES = VITALS_LIMITS.flatMap(
  ([percent, severity]): VitalsCase[] => [
    {
      name: `health ${percent}`,
      change: { health: { current: percent, maximum: 100 } },
      severities: { health: severity },
      person: severity,
    },
    // The popover shows the oxygen without decimals
    ...(Number.isInteger(percent)
      ? [
          {
            name: `oxygen ${percent} %`,
            change: { oxygen: { current: percent / 100, maximum: 1 } },
            severities: { oxygen: severity },
            person: severity,
          },
        ]
      : []),
  ],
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
    ...HEALTH_AND_OXYGEN_CASES,
    // An injury reduces the maximum: the severity uses the current health
    {
      name: "health 50 of a maximum of 50",
      change: { health: { current: 50, maximum: 50 } },
      severities: { health: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "oxygen without a maximum",
      change: { oxygen: { current: 0, maximum: 0 } },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "body temperature 35.6 °C",
      change: { body_temperature: 35.6 },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "body temperature 35.5 °C",
      change: { body_temperature: 35.5 },
      severities: { bodyTemperature: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "body temperature 35 °C",
      change: { body_temperature: 35 },
      severities: { bodyTemperature: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "body temperature 34 °C",
      change: { body_temperature: 34 },
      severities: { bodyTemperature: LiveStatusSeverity.High },
      person: LiveStatusSeverity.High,
    },
    {
      name: "body temperature 37.9 °C",
      change: { body_temperature: 37.9 },
      severities: {},
      person: LiveStatusSeverity.None,
    },
    {
      name: "body temperature 38 °C",
      change: { body_temperature: 38 },
      severities: { bodyTemperature: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.Low,
    },
    {
      name: "body temperature 39 °C",
      change: { body_temperature: 39 },
      severities: { bodyTemperature: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.Medium,
    },
    {
      name: "body temperature 40 °C",
      change: { body_temperature: 40 },
      severities: { bodyTemperature: LiveStatusSeverity.High },
      person: LiveStatusSeverity.High,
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
      name: "pulse 169.5 (shown as 170)",
      change: { heart_rate: 169.5 },
      severities: { heartRate: LiveStatusSeverity.High },
      person: LiveStatusSeverity.None,
    },
    // The outside temperature, the radiation and the breathable air have no effect on the person icon
    {
      name: "outside temperature -20 °C",
      change: { outside_temperature: -20 },
      severities: { outsideTemperature: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.None,
    },
    {
      name: "outside temperature 40 °C",
      change: { outside_temperature: 40 },
      severities: { outsideTemperature: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.None,
    },
    {
      name: "radiation 0.3",
      change: { ambient_radiation_rate: 0.3 },
      severities: { radiation: LiveStatusSeverity.Low },
      person: LiveStatusSeverity.None,
    },
    {
      name: "radiation 0.7",
      change: { ambient_radiation_rate: 0.7 },
      severities: { radiation: LiveStatusSeverity.Medium },
      person: LiveStatusSeverity.None,
    },
    {
      name: "radiation 1.5",
      change: { ambient_radiation_rate: 1.5 },
      severities: { radiation: LiveStatusSeverity.High },
      person: LiveStatusSeverity.None,
    },
    {
      name: "no breathable air",
      change: { has_breathable_air: false },
      severities: { breathableAir: LiveStatusSeverity.High },
      person: LiveStatusSeverity.None,
    },
    // Our own limits: from 1 yellow, from 3 orange, from 4 red
    {
      name: "CrimeStat 3",
      change: { crime_stat: 3 },
      severities: { crimeStat: LiveStatusSeverity.Medium },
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
      name: "low health with critical oxygen",
      change: {
        health: { current: 40, maximum: 100 },
        oxygen: { current: 0.1, maximum: 1 },
      },
      severities: {
        health: LiveStatusSeverity.Low,
        oxygen: LiveStatusSeverity.High,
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
});

/** The last life event stays until the next one: the game has no event of a revive */
describe("the life state", () => {
  const createLifeEvent = (type: number): LifeEvent => ({
    type,
    occurred_at: "2026-12-18T19:00:00.000Z",
  });

  test.each([
    { name: "no event", event: null, lifeState: LifeState.Alive },
    {
      name: "the spawn",
      event: createLifeEvent(GameEventType.ActorSpawn),
      lifeState: LifeState.Alive,
    },
    {
      name: "the death",
      event: createLifeEvent(GameEventType.ActorDead),
      lifeState: LifeState.Dead,
    },
    {
      name: "the respawn",
      event: createLifeEvent(GameEventType.ActorRespawn),
      lifeState: LifeState.Alive,
    },
    {
      name: "the downed event",
      event: createLifeEvent(GameEventType.ActorDowned),
      lifeState: LifeState.Downed,
    },
    {
      name: "an unknown value of the game",
      event: createLifeEvent(99),
      lifeState: LifeState.Alive,
    },
  ])("$name gives $lifeState", ({ event, lifeState }) => {
    expect(getLifeState(event)).toBe(lifeState);
  });
});

/** The pilot seat of an RSI Apollo Medivac in flight (made-up values) */
const FLYING_VEHICLE: VehicleStatus = {
  name: "RSI Apollo Medivac",
  class_name: "RSI_Apollo_Medivac",
  manufacturer: "Roberts Space Industries",
  type: GameVehicleType.Spaceship,
  speed: 212,
  vertical_speed: 0,
  heading: 0,
  hydrogen_fuel: 0.94,
  quantum_fuel: 0.8,
  boost: { is_engaged: false, output: 0, reserves: 1, is_critical: false },
  g_load: 1.2,
  g_load_peak: 2,
  altitude_above_ground: null,
  altitude_above_sea_level: null,
  atmospheric_density: 0,
  countermeasures: { decoys: 50, noise: 24 },
  power: {
    main: true,
    thrusters: true,
    weapons: true,
    shields: true,
    coolers: true,
    life_support: true,
    gravity_generators: true,
    sensors: true,
  },
  has_lights_on: false,
  is_landed: false,
  landing_gear: GameDeploymentState.Retracted,
  vtol: null,
  transformation: null,
  doors: null,
  annunciators: null,
  master_mode: { mode: GameMasterMode.Scm, is_spooled: true },
  shields: { total: 1, faces: [1] },
  hull_health: 1,
  flight_settings: {
    coupled: { is_enabled: true, is_active: true },
    esp: { is_enabled: true, is_active: true },
    gravity_compensation: { is_enabled: true, is_active: true },
    g_safe: { is_enabled: true, is_active: true },
    cruise_control: { is_enabled: false, is_active: false },
    speed_limiter: { is_enabled: true, is_active: true },
    proximity_assist: { is_enabled: false, is_active: false },
    landing_proximity_assist: { is_enabled: true, is_active: false },
    stability_assist: { is_enabled: true, is_active: true },
    ifcs_core: { is_enabled: true, is_active: true },
    wind_compensation: { is_enabled: true, is_active: true },
    command_behaviour: { is_enabled: true, is_active: true },
    has_spacebrake_boost: true,
    has_g_safe_off_while_boosting: true,
    has_advanced_hud_scm: true,
    has_advanced_hud_nav: false,
    has_advanced_hud_labels: false,
    has_course_prediction: true,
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
      hydrogenFuel: LiveStatusSeverity.None,
      quantumFuel: LiveStatusSeverity.None,
      boost: LiveStatusSeverity.None,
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
    const vehicle: VehicleStatus = {
      ...FLYING_VEHICLE,
      power: { ...FLYING_VEHICLE.power!, shields: false },
      shields: { total: 0, faces: [] },
    };

    expect(getShipValueSeverities(vehicle).shields).toBe(
      LiveStatusSeverity.Low,
    );
    expect(getShipSeverity(vehicle)).toBe(LiveStatusSeverity.Low);
  });

  test("a vehicle without shields, hull health and fuel has no severity for them", () => {
    const vehicle = {
      ...FLYING_VEHICLE,
      shields: null,
      hull_health: null,
      hydrogen_fuel: null,
      quantum_fuel: null,
    };

    expect(getShipValueSeverities(vehicle)).toEqual({
      hullHealth: LiveStatusSeverity.None,
      shields: LiveStatusSeverity.None,
      hydrogenFuel: LiveStatusSeverity.None,
      quantumFuel: LiveStatusSeverity.None,
      boost: LiveStatusSeverity.None,
    });
    expect(getShipSeverity(vehicle)).toBe(LiveStatusSeverity.None);
  });

  // The official limits of the fuel: at 50 % yellow, at 20 % orange
  test.each([
    { fuel: 0.51, severity: LiveStatusSeverity.None },
    { fuel: 0.5, severity: LiveStatusSeverity.Low },
    { fuel: 0.2, severity: LiveStatusSeverity.Medium },
    { fuel: 0, severity: LiveStatusSeverity.Medium },
  ])("a fuel of $fuel does not change the ship icon", ({ fuel, severity }) => {
    const vehicle = {
      ...FLYING_VEHICLE,
      hydrogen_fuel: fuel,
      quantum_fuel: fuel,
    };

    expect(getShipValueSeverities(vehicle)).toMatchObject({
      hydrogenFuel: severity,
      quantumFuel: severity,
    });
    expect(getShipSeverity(vehicle)).toBe(LiveStatusSeverity.None);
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

describe("the parts of the lineup status", () => {
  const RECEIVED_AT = new Date("2026-11-29T18:00:00.000Z");
  const SHARD = "pub_euw1b_10000000_100";
  const LOCATION: LocationValue = {
    locations: [
      { id: "NyxSolarSystem", name: "Nyx System" },
      { id: "Nyx_Levski", name: "Levski" },
    ],
    jurisdiction: null,
    is_armistice_zone: false,
  };
  const PLAYER_STATUS: PlayerStatusValue = {
    vitals: HEALTHY_VITALS,
    vehicle: FLYING_VEHICLE,
    weapons: null,
    tracked_contract: null,
    last_life_event: null,
  };
  const NO_VALUE = { status: CurrentStateStatus.NoValue, value: null };
  const NOT_SHARED = {
    status: CurrentStateStatus.NotShared,
    state: null,
  } as const;

  const CONTEXT = {
    observed_at: RECEIVED_AT.toISOString(),
    game_environment: "LIVE",
    game_build: null,
    owner_id: "owner",
    connector_id: ConnectorId.Grpc,
    received_at: RECEIVED_AT.toISOString(),
  };

  type StatusWithValue = CurrentStateStatus.Stale | CurrentStateStatus.Current;

  const createViews = (
    status: StatusWithValue,
    playerStatus: PlayerStatusValue,
    sessionState = GameSessionState.InGame,
  ): PresenceStateViews => ({
    playerStatus: {
      status,
      receivedAt: RECEIVED_AT,
      state: {
        ...CONTEXT,
        capability_id: CapabilityId.PlayerStatus,
        capability_version: PLAYER_STATUS_CAPABILITY.version,
        value: playerStatus,
      },
    },
    location: {
      status,
      receivedAt: RECEIVED_AT,
      state: {
        ...CONTEXT,
        capability_id: CapabilityId.Location,
        capability_version: LOCATION_CAPABILITY.version,
        value: LOCATION,
      },
    },
    gameSession: {
      status,
      receivedAt: RECEIVED_AT,
      state: {
        ...CONTEXT,
        capability_id: CapabilityId.GameSession,
        capability_version: GAME_SESSION_CAPABILITY.version,
        value: {
          state: sessionState,
          game_mode: "SC_Default",
          debug: {
            frames_per_second: 60,
            frame_time_milliseconds: 16,
            video_memory_used: 1,
            video_memory_budget: 2,
            ping_milliseconds: 30,
            server_frames_per_second: 20,
            universe_time: 0,
            shard: SHARD,
          },
        },
      },
    },
  });

  test("a player in the universe has all parts, and an empty part has no value", () => {
    expect(
      getLineupStatus(
        createViews(CurrentStateStatus.Current, {
          ...PLAYER_STATUS,
          vehicle: null,
        }),
      ),
    ).toEqual({
      vitals: { status: CurrentStateStatus.Current, value: HEALTHY_VITALS },
      vehicle: NO_VALUE,
      location: { status: CurrentStateStatus.Current, value: LOCATION },
      lifeState: LifeState.Alive,
      contract: null,
      shard: SHARD,
      serverFramesPerSecond: 20,
      sessionStateOutsideOfUniverse: null,
    });
  });

  // The last values of the universe are not stale yet, but no longer correct
  test.each([GameSessionState.FrontEnd, GameSessionState.Loading])(
    "the session state %s hides the values of the universe",
    (sessionState) => {
      expect(
        getLineupStatus(
          createViews(CurrentStateStatus.Current, PLAYER_STATUS, sessionState),
        ),
      ).toEqual({
        vitals: NO_VALUE,
        vehicle: NO_VALUE,
        location: NO_VALUE,
        lifeState: null,
        contract: null,
        shard: null,
        serverFramesPerSecond: null,
        sessionStateOutsideOfUniverse: sessionState,
      });
    },
  );

  test("stale values stay, also from before the main menu", () => {
    expect(
      getLineupStatus(
        createViews(
          CurrentStateStatus.Stale,
          PLAYER_STATUS,
          GameSessionState.FrontEnd,
        ),
      ),
    ).toMatchObject({
      vehicle: { status: CurrentStateStatus.Stale, value: FLYING_VEHICLE },
      location: { status: CurrentStateStatus.Stale, value: LOCATION },
      sessionStateOutsideOfUniverse: null,
    });
  });

  // Each state has its own grant
  test("a location without a shared player status shows alone", () => {
    const views: PresenceStateViews = {
      ...createViews(CurrentStateStatus.Current, PLAYER_STATUS),
      playerStatus: NOT_SHARED,
      gameSession: NOT_SHARED,
    };
    const part = { status: CurrentStateStatus.NotShared, value: null };

    expect(getLineupStatus(views)).toEqual({
      vitals: part,
      vehicle: part,
      location: { status: CurrentStateStatus.Current, value: LOCATION },
      lifeState: null,
      contract: null,
      shard: null,
      serverFramesPerSecond: null,
      sessionStateOutsideOfUniverse: null,
    });
    expect(
      getNewestView([views.playerStatus, views.location, views.gameSession]),
    ).toBe(views.location);
  });
});
