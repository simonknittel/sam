import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { CapabilityId, ConnectorId } from "./catalog.js";
import {
  applyCurrentStateChange,
  createCurrentStateChange,
} from "./stateChanges.js";
import {
  currentStateChangeSchema,
  currentStateSchema,
  type CurrentState,
} from "./stateValues.js";

const CASES_PATH = join(
  import.meta.dirname,
  "../../../../../remote-control-program-fixtures/grpc-frames/cases-5.0.json",
);

const { capability_versions: capabilityVersions, cases } = JSON.parse(
  await readFile(CASES_PATH, { encoding: "utf8" }),
) as {
  readonly capability_versions: Readonly<Record<string, number>>;
  readonly cases: readonly {
    readonly expected: Readonly<Record<string, unknown>>;
  }[];
};

const START = Date.parse("2026-12-20T18:00:00.000Z");
const toTime = (second: number) =>
  new Date(START + second * 1_000).toISOString();

const createState = (
  capabilityId: string,
  value: unknown,
  second: number,
): CurrentState =>
  currentStateSchema.parse({
    capability_id: capabilityId,
    capability_version: capabilityVersions[capabilityId],
    value,
    observed_at: toTime(second),
    received_at: toTime(second),
    game_environment: "PTU",
    game_build: "13459838",
    owner_id: "owner1",
    connector_id: ConnectorId.Grpc,
  });

/** The change as the viewer gets it: JSON that matches the schema */
const send = (base: CurrentState, next: CurrentState) => {
  const change = createCurrentStateChange(base, next);
  if (change === null) throw new Error("The viewer needs the full state");
  return currentStateChangeSchema.parse(JSON.parse(JSON.stringify(change)));
};

const listValues = (capabilityId: string) =>
  cases.flatMap(({ expected }) =>
    capabilityId in expected ? [expected[capabilityId]] : [],
  );

const PLAYER_STATUS_VALUES = listValues(CapabilityId.PlayerStatus);

const getSeatedPlayerStatus = () => {
  const state = PLAYER_STATUS_VALUES.map((value) =>
    createState(CapabilityId.PlayerStatus, value, 0),
  ).find(
    (candidate) =>
      candidate.capability_id === CapabilityId.PlayerStatus &&
      candidate.value.vehicle?.shields !== null,
  );
  if (
    state?.capability_id !== CapabilityId.PlayerStatus ||
    !state.value.vehicle
  )
    throw new Error("No case has a vehicle with shields");
  return { state, vehicle: state.value.vehicle };
};

describe("the change between two states", () => {
  test.each(Object.keys(capabilityVersions))(
    "gives the next state for each pair of the values of %s",
    (capabilityId) => {
      const values = listValues(capabilityId);
      expect(values.length).toBeGreaterThan(1);

      for (const previousValue of values)
        for (const nextValue of values) {
          const base = createState(capabilityId, previousValue, 1);
          const next = createState(capabilityId, nextValue, 2);

          expect(applyCurrentStateChange(base, send(base, next))).toEqual(next);
        }
    },
  );

  test("has only the changed fields, and keeps the identity of the other parts", () => {
    const { state, vehicle } = getSeatedPlayerStatus();
    const next = createState(
      CapabilityId.PlayerStatus,
      { ...state.value, vehicle: { ...vehicle, speed: 123.5 } },
      1,
    );

    const change = send(state, next);
    expect(change.changes).toEqual({ "vehicle.speed": 123.5 });

    const applied = applyCurrentStateChange(state, change);
    if (applied?.capability_id !== CapabilityId.PlayerStatus)
      throw new Error("The change does not apply");
    expect(applied.value.vitals).toBe(state.value.vitals);
    expect(applied.value.vehicle?.power).toBe(vehicle.power);
  });

  test("has the full part when the part disappears or a list gets a different length", () => {
    const { state, vehicle } = getSeatedPlayerStatus();

    const withoutVehicle = createState(
      CapabilityId.PlayerStatus,
      { ...state.value, vehicle: null },
      1,
    );
    expect(send(state, withoutVehicle).changes).toEqual({ vehicle: null });
    expect(
      send(withoutVehicle, { ...state, observed_at: toTime(2) }).changes,
    ).toEqual({ vehicle });

    const withOneFace = createState(
      CapabilityId.PlayerStatus,
      {
        ...state.value,
        vehicle: {
          ...vehicle,
          shields: { total: 0.5, faces: [0.1, 0.2, 0.3] },
        },
      },
      1,
    );
    expect(send(state, withOneFace).changes).toHaveProperty(
      ["vehicle.shields.faces"],
      [0.1, 0.2, 0.3],
    );
  });

  test("is empty when only the time is newer", () => {
    const { state } = getSeatedPlayerStatus();
    const next = { ...state, observed_at: toTime(5), received_at: toTime(6) };

    const change = send(state, next);
    expect(change.changes).toEqual({});
    expect(applyCurrentStateChange(state, change)).toEqual(next);
  });

  test("is null for a different context and without a newer observation", () => {
    const { state } = getSeatedPlayerStatus();

    expect(
      createCurrentStateChange(state, {
        ...state,
        observed_at: toTime(1),
        game_environment: "LIVE",
      }),
    ).toBeNull();
    expect(createCurrentStateChange(state, { ...state })).toBeNull();
  });
});

describe("applyCurrentStateChange", () => {
  const { state } = getSeatedPlayerStatus();
  const change = {
    owner_id: state.owner_id,
    capability_id: state.capability_id,
    base_observed_at: state.observed_at,
    observed_at: toTime(1),
    received_at: toTime(1),
    changes: {},
  };

  test("refuses a change of a different base, for example after a lost event", () => {
    expect(
      applyCurrentStateChange(state, {
        ...change,
        base_observed_at: toTime(-1),
      }),
    ).toBeNull();
    expect(
      applyCurrentStateChange(state, { ...change, owner_id: "owner2" }),
    ).toBeNull();
  });

  test.each([
    ["an unknown field", { "vehicle.unknown": 1 }],
    ["a field of a part that the base does not have", { "weapons.x.y": 1 }],
    ["a field of the prototype", { "__proto__.polluted": true }],
    ["a constructor", { "constructor.prototype.polluted": true }],
    ["an item outside of the list", { "vehicle.shields.faces[99]": 1 }],
    ["a value that the schema refuses", { "vehicle.speed": "fast" }],
  ])("refuses %s", (_description, changes) => {
    expect(
      applyCurrentStateChange(state, {
        ...change,
        changes: JSON.parse(JSON.stringify(changes)) as typeof changes,
      }),
    ).toBeNull();
    expect({}).not.toHaveProperty("polluted");
  });
});
