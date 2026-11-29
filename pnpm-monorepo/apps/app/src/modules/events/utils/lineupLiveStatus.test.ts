import {
  GameLocomotion,
  GameMasterModeLamp,
  type PlayerVitalsValue,
  type ShipStatusValue,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  getCountermeasureLevels,
  getPersonLevel,
  getShipLevel,
  getVitalLevels,
  LiveStatusLevel,
  type VitalLevels,
} from "./lineupLiveStatus";

/** The values of the owner on foot in a hangar (recordings of 2026-11-29) */
const HEALTHY_VITALS: PlayerVitalsValue = {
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
};

const HEALTHY_LEVELS: VitalLevels = {
  health: LiveStatusLevel.Normal,
  oxygen: LiveStatusLevel.Normal,
  hunger: LiveStatusLevel.Normal,
  thirst: LiveStatusLevel.Normal,
  bodyTemperature: LiveStatusLevel.Normal,
};

/** Each limit of each value, with the level of the value and of the person icon */
describe("the levels of the vitals", () => {
  test.each([
    { name: "healthy", change: {}, levels: {}, person: LiveStatusLevel.Normal },
    {
      name: "health 70",
      change: { health: { current: 70, maximum: 100 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "health below 70",
      change: { health: { current: 69.9, maximum: 100 } },
      levels: { health: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "health 30",
      change: { health: { current: 30, maximum: 100 } },
      levels: { health: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "health below 30",
      change: { health: { current: 29.9, maximum: 100 } },
      levels: { health: LiveStatusLevel.Critical },
      person: LiveStatusLevel.Critical,
    },
    {
      name: "health just above 0",
      change: { health: { current: 0.1, maximum: 100 } },
      levels: { health: LiveStatusLevel.Critical },
      person: LiveStatusLevel.Critical,
    },
    {
      name: "health 0",
      change: { health: { current: 0, maximum: 100 } },
      levels: { health: LiveStatusLevel.Dead },
      person: LiveStatusLevel.Dead,
    },
    {
      name: "health 0 without a maximum",
      change: { health: { current: 0, maximum: 0 } },
      levels: { health: LiveStatusLevel.Dead },
      person: LiveStatusLevel.Dead,
    },
    {
      name: "health 80 without a maximum",
      change: { health: { current: 80, maximum: 0 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    // An injury reduces the maximum: the levels use the full health of 100
    {
      name: "health 50 of a maximum of 50",
      change: { health: { current: 50, maximum: 50 } },
      levels: { health: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "health 20 of a maximum of 50",
      change: { health: { current: 20, maximum: 50 } },
      levels: { health: LiveStatusLevel.Critical },
      person: LiveStatusLevel.Critical,
    },
    {
      name: "health 80 of a maximum of 100",
      change: { health: { current: 80, maximum: 100 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "oxygen at 30 %",
      change: { oxygen: { current: 0.3, maximum: 1 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "oxygen below 30 %",
      change: { oxygen: { current: 0.29, maximum: 1 } },
      levels: { oxygen: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "oxygen without a maximum",
      change: { oxygen: { current: 0, maximum: 0 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "hunger at 25",
      change: { hunger: { current: 25, maximum: 100 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "hunger below 25",
      change: { hunger: { current: 24.9, maximum: 100 } },
      levels: { hunger: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "thirst at 25",
      change: { thirst: { current: 25, maximum: 100 } },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "thirst below 25",
      change: { thirst: { current: 24.9, maximum: 100 } },
      levels: { thirst: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "body temperature at 35 °C",
      change: { body_temperature: 35 },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "body temperature below 35 °C",
      change: { body_temperature: 34.9 },
      levels: { bodyTemperature: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "body temperature at 39 °C",
      change: { body_temperature: 39 },
      levels: {},
      person: LiveStatusLevel.Normal,
    },
    {
      name: "body temperature above 39 °C",
      change: { body_temperature: 39.1 },
      levels: { bodyTemperature: LiveStatusLevel.Impaired },
      person: LiveStatusLevel.Impaired,
    },
    {
      name: "critical health with low oxygen",
      change: {
        health: { current: 10, maximum: 100 },
        oxygen: { current: 0.1, maximum: 1 },
      },
      levels: {
        health: LiveStatusLevel.Critical,
        oxygen: LiveStatusLevel.Impaired,
      },
      person: LiveStatusLevel.Critical,
    },
    {
      name: "dead with low oxygen",
      change: {
        health: { current: 0, maximum: 100 },
        oxygen: { current: 0, maximum: 1 },
      },
      levels: {
        health: LiveStatusLevel.Dead,
        oxygen: LiveStatusLevel.Impaired,
      },
      person: LiveStatusLevel.Dead,
    },
  ] satisfies {
    name: string;
    change: Partial<PlayerVitalsValue>;
    levels: Partial<VitalLevels>;
    person: LiveStatusLevel;
  }[])("$name", ({ change, levels, person }) => {
    const vitals = { ...HEALTHY_VITALS, ...change };

    expect(getVitalLevels(vitals)).toEqual({ ...HEALTHY_LEVELS, ...levels });
    expect(getPersonLevel(vitals)).toBe(person);
  });
});

/** The pilot seat of an Aegis Tiburon in flight (recordings of 2026-11-29) */
const FLYING_VEHICLE: NonNullable<ShipStatusValue["vehicle"]> = {
  class_name: "AEGS_Tiburon",
  speed: 212,
  hydrogen_fuel: 0.94,
  boost_capacity: 0.5,
  g_load: 1.2,
  altitude_above_ground: null,
  countermeasures: { decoys: 50, noise: 24 },
  power: { main: true, thrusters: true, weapons: true, shields: true },
  has_lights_on: false,
  is_decoupled: false,
  master_mode_lamp: GameMasterModeLamp.Scm,
};

describe("the levels of the countermeasures", () => {
  test.each([
    {
      name: "decoys and noise left",
      countermeasures: { decoys: 50, noise: 24 },
      levels: { decoys: LiveStatusLevel.Normal, noise: LiveStatusLevel.Normal },
      ship: LiveStatusLevel.Normal,
    },
    {
      name: "no decoys left",
      countermeasures: { decoys: 0, noise: 24 },
      levels: {
        decoys: LiveStatusLevel.Impaired,
        noise: LiveStatusLevel.Normal,
      },
      ship: LiveStatusLevel.Impaired,
    },
    {
      name: "no noise left",
      countermeasures: { decoys: 50, noise: 0 },
      levels: {
        decoys: LiveStatusLevel.Normal,
        noise: LiveStatusLevel.Impaired,
      },
      ship: LiveStatusLevel.Impaired,
    },
  ])("$name", ({ countermeasures, levels, ship }) => {
    expect(getCountermeasureLevels(countermeasures)).toEqual(levels);
    expect(getShipLevel({ ...FLYING_VEHICLE, countermeasures })).toBe(ship);
  });

  test("a seat without countermeasures gives a neutral ship icon", () => {
    expect(
      getShipLevel({ ...FLYING_VEHICLE, countermeasures: null }),
    ).toBeNull();
  });
});
