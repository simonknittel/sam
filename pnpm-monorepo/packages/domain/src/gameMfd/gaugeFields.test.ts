import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  CAPABILITY_CATALOG,
  type StateCapabilityId,
} from "../remoteControlProgram/catalog.js";
import {
  GameAnnunciatorState,
  GameEventType,
} from "../remoteControlProgram/gameTelemetryEnums.js";
import { STATE_FIELD_DEFINITIONS } from "../remoteControlProgram/stateFields.js";
import {
  stateValueSchema,
  type PlayerStatusValue,
} from "../remoteControlProgram/stateValues.js";
import { GAUGE_FIELDS, GaugeFieldId, readGaugeField } from "./gaugeFields.js";

type FrameValues = Readonly<Partial<Record<StateCapabilityId, unknown>>>;

/** The values of the frames of the game (see `fixtures.test.ts`) */
const { cases } = JSON.parse(
  await readFile(
    join(
      import.meta.dirname,
      "../../../../../remote-control-program-fixtures/grpc-frames/cases-5.0.json",
    ),
    { encoding: "utf8" },
  ),
) as {
  readonly cases: readonly {
    readonly description: string;
    readonly expected: FrameValues;
  }[];
};

const getFrameValues = (description: string) => {
  const frameCase = cases.find((candidate) =>
    candidate.description.startsWith(description),
  );
  if (!frameCase) throw new Error(`No frame "${description}"`);
  return frameCase.expected;
};

const readField = (fieldId: GaugeFieldId, values: FrameValues) => {
  const { capabilityId } = GAUGE_FIELDS[fieldId];
  const value = values[capabilityId];

  return readGaugeField(
    fieldId,
    value === undefined
      ? null
      : stateValueSchema.parse({
          capability_id: capabilityId,
          capability_version: CAPABILITY_CATALOG[capabilityId].version,
          value,
        }),
  );
};

const PILOT = getFrameValues("Seated as the pilot of a powered RSI Apollo");
const ON_FOOT = getFrameValues("On foot after the spawn");

const changePlayerStatus = (
  change: (value: PlayerStatusValue) => void,
): FrameValues => {
  const values = structuredClone(PILOT) as { player_status: PlayerStatusValue };
  change(values.player_status);
  return values;
};

describe("gauge fields", () => {
  test("each field of the states has a gauge, and each path is a field or a part with fields", () => {
    const gauges = Object.values(GAUGE_FIELDS).map(
      ({ capabilityId, path }) => ({
        capabilityId,
        path: path.replaceAll(/\[\d\]/g, "[]"),
      }),
    );
    const isPartOf = (path: string, part: string) =>
      path === part ||
      path.startsWith(`${part}.`) ||
      path.startsWith(`${part}[]`);
    const fields = Object.entries(STATE_FIELD_DEFINITIONS).flatMap(
      ([capabilityId, definitions]) =>
        Object.keys(definitions).map((path) => ({ capabilityId, path })),
    );

    // A part with a list has a gauge for each field of its items
    expect(
      fields.filter(
        (field) =>
          !gauges.some(
            ({ capabilityId, path }) =>
              capabilityId === field.capabilityId &&
              (path === field.path || field.path.startsWith(`${path}.`)),
          ),
      ),
    ).toEqual([]);
    expect(
      gauges.filter(
        (gauge) =>
          !fields.some(
            ({ capabilityId, path }) =>
              capabilityId === gauge.capabilityId && isPartOf(path, gauge.path),
          ),
      ),
    ).toEqual([]);
  });

  test("the values are in the unit of the field", () => {
    const values = changePlayerStatus(({ vehicle, vitals }) => {
      vehicle!.speed = 100;
      vehicle!.shields!.total = 0.5;
      vitals!.oxygen = { current: 0.75, maximum: 1 };
    });

    expect(readField(GaugeFieldId.ShipName, values)).toBe("RSI Apollo Medivac");
    expect(readField(GaugeFieldId.Speed, values)).toBe(100);
    expect(readField(GaugeFieldId.Shields, values)).toBe(50);
    expect(readField(GaugeFieldId.Oxygen, values)).toBe(75);
    expect(readField(GaugeFieldId.Thirst, values)).toBe(87.25);
    expect(readField(GaugeFieldId.Pressure, values)).toBe(1013.25);
    expect(readField(GaugeFieldId.VerticalSpeed, values)).toBe(0.125);
    expect(readField(GaugeFieldId.Balance, values)).toBe(123_456);
    expect(readField(GaugeFieldId.WarningWeapons, values)).toBe(
      GameAnnunciatorState.MinorOn,
    );
  });

  test("a setting is the setting of the pilot, and two fields are the opposite of the game", () => {
    const values = changePlayerStatus(({ vehicle, weapons }) => {
      vehicle!.flight_settings.coupled = { is_enabled: true, is_active: false };
      vehicle!.flight_settings.esp = { is_enabled: true, is_active: false };
      weapons!.settings.is_gimbal_locked = false;
    });

    expect(readField(GaugeFieldId.EnhancedStickPrecision, values)).toBe(true);
    expect(readField(GaugeFieldId.Decoupled, values)).toBe(false);
    expect(readField(GaugeFieldId.FreeGimbals, values)).toBe(true);
    expect(readField(GaugeFieldId.Decoupled, PILOT)).toBe(true);
    expect(readField(GaugeFieldId.FreeGimbals, PILOT)).toBe(false);
  });

  test("a text of a list gives the smallest place, the system and all levels", () => {
    expect(readField(GaugeFieldId.Location, PILOT)).toBe("Levski");
    expect(readField(GaugeFieldId.StarSystem, PILOT)).toBe("Nyx System");
    expect(readField(GaugeFieldId.LocationLevels, PILOT)).toBe(
      "Nyx System / Nyx / Levski",
    );
    expect(readField(GaugeFieldId.WeaponsInstalled, PILOT)).toBe(4);
  });

  test("a ship with one shield face has only the front", () => {
    expect(readField(GaugeFieldId.ShieldFront, PILOT)).toBe(100);
    expect(readField(GaugeFieldId.ShieldBack, PILOT)).toBeNull();
  });

  test("a moment is in milliseconds", () => {
    const values = changePlayerStatus((value) => {
      value.last_life_event = {
        type: GameEventType.ActorDowned,
        occurred_at: "2026-12-27T10:00:00.000Z",
      };
    });

    expect(readField(GaugeFieldId.LastLifeEvent, values)).toBe(
      GameEventType.ActorDowned,
    );
    expect(readField(GaugeFieldId.LastLifeEventTime, values)).toBe(
      Date.UTC(2026, 11, 27, 10),
    );
    expect(readField(GaugeFieldId.LastLifeEventTime, PILOT)).toBeNull();
  });

  test("an unknown value is not 0 and not off", () => {
    const values = {
      ...changePlayerStatus(({ vehicle }) => {
        vehicle!.power = null;
        vehicle!.shields = null;
        vehicle!.hull_health = null;
        vehicle!.annunciators!.hit = GameAnnunciatorState.Unspecified;
        vehicle!.annunciators!.missile = 99;
      }),
      wallet_balance: { balance: 0 },
    };

    for (const fieldId of [
      GaugeFieldId.PowerMain,
      GaugeFieldId.Shields,
      GaugeFieldId.Hull,
      GaugeFieldId.AltitudeAboveSeaLevel,
      GaugeFieldId.QuantumDistance,
      GaugeFieldId.WarningHit,
      GaugeFieldId.WarningMissile,
      GaugeFieldId.Balance,
    ])
      expect(readField(fieldId, values), fieldId).toBeNull();

    expect(readField(GaugeFieldId.Health, ON_FOOT)).toBe(100);
    for (const fieldId of [
      GaugeFieldId.ShipName,
      GaugeFieldId.Speed,
      GaugeFieldId.Landed,
      GaugeFieldId.StaggeredFire,
      GaugeFieldId.Balance,
      GaugeFieldId.ArmisticeZone,
      GaugeFieldId.FrameRate,
    ])
      expect(readField(fieldId, ON_FOOT), fieldId).toBeNull();
  });
});
