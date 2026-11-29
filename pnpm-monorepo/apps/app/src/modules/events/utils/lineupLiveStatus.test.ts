import { GameLocomotion, type PlayerVitalsValue } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  formatSeatName,
  formatVehicleClassName,
  getPersonCondition,
  PersonCondition,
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

describe("getPersonCondition", () => {
  test.each([
    {
      name: "healthy",
      change: {},
      expected: PersonCondition.Normal,
    },
    {
      name: "health at 70 %",
      change: { health: { current: 70, maximum: 100 } },
      expected: PersonCondition.Normal,
    },
    {
      name: "health below 70 %",
      change: { health: { current: 69.9, maximum: 100 } },
      expected: PersonCondition.Impaired,
    },
    {
      name: "health at 30 %",
      change: { health: { current: 30, maximum: 100 } },
      expected: PersonCondition.Impaired,
    },
    {
      name: "health below 30 %",
      change: { health: { current: 29.9, maximum: 100 } },
      expected: PersonCondition.Critical,
    },
    {
      name: "health 0",
      change: { health: { current: 0, maximum: 100 } },
      expected: PersonCondition.Critical,
    },
    {
      name: "health 0 without a maximum",
      change: { health: { current: 0, maximum: 0 } },
      expected: PersonCondition.Critical,
    },
    {
      name: "health without a maximum",
      change: { health: { current: 50, maximum: 0 } },
      expected: PersonCondition.Normal,
    },
    {
      name: "oxygen at 30 %",
      change: { oxygen: { current: 0.3, maximum: 1 } },
      expected: PersonCondition.Normal,
    },
    {
      name: "oxygen below 30 %",
      change: { oxygen: { current: 0.29, maximum: 1 } },
      expected: PersonCondition.Impaired,
    },
    {
      name: "oxygen without a maximum",
      change: { oxygen: { current: 0, maximum: 0 } },
      expected: PersonCondition.Normal,
    },
    {
      name: "hunger at 25",
      change: { hunger: { current: 25, maximum: 100 } },
      expected: PersonCondition.Normal,
    },
    {
      name: "hunger below 25",
      change: { hunger: { current: 24.9, maximum: 100 } },
      expected: PersonCondition.Impaired,
    },
    {
      name: "thirst at 25",
      change: { thirst: { current: 25, maximum: 100 } },
      expected: PersonCondition.Normal,
    },
    {
      name: "thirst below 25",
      change: { thirst: { current: 24.9, maximum: 100 } },
      expected: PersonCondition.Impaired,
    },
    {
      name: "body temperature at 35 °C",
      change: { body_temperature: 35 },
      expected: PersonCondition.Normal,
    },
    {
      name: "body temperature below 35 °C",
      change: { body_temperature: 34.9 },
      expected: PersonCondition.Impaired,
    },
    {
      name: "body temperature at 39 °C",
      change: { body_temperature: 39 },
      expected: PersonCondition.Normal,
    },
    {
      name: "body temperature above 39 °C",
      change: { body_temperature: 39.1 },
      expected: PersonCondition.Impaired,
    },
    {
      name: "critical health with low oxygen",
      change: {
        health: { current: 10, maximum: 100 },
        oxygen: { current: 0.1, maximum: 1 },
      },
      expected: PersonCondition.Critical,
    },
  ] satisfies {
    name: string;
    change: Partial<PlayerVitalsValue>;
    expected: PersonCondition;
  }[])("$name", ({ change, expected }) => {
    expect(getPersonCondition({ ...HEALTHY_VITALS, ...change })).toBe(
      expected,
    );
  });
});

describe("formatVehicleClassName", () => {
  test.each([
    { className: "AEGS_Tiburon", expected: "Aegis Tiburon" },
    { className: "ANVL_Hornet_F7C_Mk2", expected: "Anvil Hornet F7C Mk2" },
    {
      className: "RSI_Constellation_Andromeda",
      expected: "Roberts Space Industries Constellation Andromeda",
    },
    { className: "XXXX_Unknown", expected: "XXXX_Unknown" },
    { className: "AEGS", expected: "AEGS" },
    { className: "constructor_Ship", expected: "constructor_Ship" },
  ])("$className", ({ className, expected }) => {
    expect(formatVehicleClassName(className)).toBe(expected);
  });
});

describe("formatSeatName", () => {
  test.each([
    {
      seatName: "AEGS_Tiburon_SeatDashboard_Pilot",
      expected: "Aegis Tiburon · Pilot",
    },
    { seatName: "AEGS_Tiburon_SeatDashboard", expected: "Aegis Tiburon" },
    { seatName: "Bench_Left", expected: "Bench Left" },
  ])("$seatName", ({ seatName, expected }) => {
    expect(formatSeatName(seatName)).toBe(expected);
  });
});
