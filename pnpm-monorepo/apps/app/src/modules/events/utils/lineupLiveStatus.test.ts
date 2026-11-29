import { GameLocomotion, type PlayerVitalsValue } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  getPersonLevel,
  getVitalLevels,
  VitalLevel,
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
  health: VitalLevel.Normal,
  oxygen: VitalLevel.Normal,
  hunger: VitalLevel.Normal,
  thirst: VitalLevel.Normal,
  bodyTemperature: VitalLevel.Normal,
};

/** Each limit of each value, with the level of the value and of the person icon */
describe("the levels of the vitals", () => {
  test.each([
    { name: "healthy", change: {}, levels: {}, person: VitalLevel.Normal },
    {
      name: "health 70",
      change: { health: { current: 70, maximum: 100 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "health below 70",
      change: { health: { current: 69.9, maximum: 100 } },
      levels: { health: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "health 30",
      change: { health: { current: 30, maximum: 100 } },
      levels: { health: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "health below 30",
      change: { health: { current: 29.9, maximum: 100 } },
      levels: { health: VitalLevel.Critical },
      person: VitalLevel.Critical,
    },
    {
      name: "health just above 0",
      change: { health: { current: 0.1, maximum: 100 } },
      levels: { health: VitalLevel.Critical },
      person: VitalLevel.Critical,
    },
    {
      name: "health 0",
      change: { health: { current: 0, maximum: 100 } },
      levels: { health: VitalLevel.Dead },
      person: VitalLevel.Dead,
    },
    {
      name: "health 0 without a maximum",
      change: { health: { current: 0, maximum: 0 } },
      levels: { health: VitalLevel.Dead },
      person: VitalLevel.Dead,
    },
    {
      name: "health 80 without a maximum",
      change: { health: { current: 80, maximum: 0 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    // An injury reduces the maximum: the levels use the full health of 100
    {
      name: "health 50 of a maximum of 50",
      change: { health: { current: 50, maximum: 50 } },
      levels: { health: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "health 20 of a maximum of 50",
      change: { health: { current: 20, maximum: 50 } },
      levels: { health: VitalLevel.Critical },
      person: VitalLevel.Critical,
    },
    {
      name: "health 80 of a maximum of 100",
      change: { health: { current: 80, maximum: 100 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "oxygen at 30 %",
      change: { oxygen: { current: 0.3, maximum: 1 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "oxygen below 30 %",
      change: { oxygen: { current: 0.29, maximum: 1 } },
      levels: { oxygen: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "oxygen without a maximum",
      change: { oxygen: { current: 0, maximum: 0 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "hunger at 25",
      change: { hunger: { current: 25, maximum: 100 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "hunger below 25",
      change: { hunger: { current: 24.9, maximum: 100 } },
      levels: { hunger: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "thirst at 25",
      change: { thirst: { current: 25, maximum: 100 } },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "thirst below 25",
      change: { thirst: { current: 24.9, maximum: 100 } },
      levels: { thirst: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "body temperature at 35 °C",
      change: { body_temperature: 35 },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "body temperature below 35 °C",
      change: { body_temperature: 34.9 },
      levels: { bodyTemperature: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "body temperature at 39 °C",
      change: { body_temperature: 39 },
      levels: {},
      person: VitalLevel.Normal,
    },
    {
      name: "body temperature above 39 °C",
      change: { body_temperature: 39.1 },
      levels: { bodyTemperature: VitalLevel.Impaired },
      person: VitalLevel.Impaired,
    },
    {
      name: "critical health with low oxygen",
      change: {
        health: { current: 10, maximum: 100 },
        oxygen: { current: 0.1, maximum: 1 },
      },
      levels: { health: VitalLevel.Critical, oxygen: VitalLevel.Impaired },
      person: VitalLevel.Critical,
    },
    {
      name: "dead with low oxygen",
      change: {
        health: { current: 0, maximum: 100 },
        oxygen: { current: 0, maximum: 1 },
      },
      levels: { health: VitalLevel.Dead, oxygen: VitalLevel.Impaired },
      person: VitalLevel.Dead,
    },
  ] satisfies {
    name: string;
    change: Partial<PlayerVitalsValue>;
    levels: Partial<VitalLevels>;
    person: VitalLevel;
  }[])("$name", ({ change, levels, person }) => {
    const vitals = { ...HEALTHY_VITALS, ...change };

    expect(getVitalLevels(vitals)).toEqual({ ...HEALTHY_LEVELS, ...levels });
    expect(getPersonLevel(vitals)).toBe(person);
  });
});
