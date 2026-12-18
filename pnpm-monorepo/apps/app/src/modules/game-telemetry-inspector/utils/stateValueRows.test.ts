import {
  CapabilityId,
  GameMasterMode,
  GameSessionState,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { getStateValueRows, StateValueKind } from "./stateValueRows";

describe("getStateValueRows", () => {
  test("gives each field with its path, in the order of the value", () => {
    expect(
      getStateValueRows(CapabilityId.Location, {
        locations: [
          { id: "Stanton", name: "Stanton" },
          { id: "Nyx_Levski", name: "Levski" },
        ],
        jurisdiction: null,
        is_armistice_zone: true,
      }),
    ).toEqual([
      {
        path: "locations[0].id",
        value: { kind: StateValueKind.Scalar, text: "Stanton", meaning: null },
      },
      {
        path: "locations[0].name",
        value: { kind: StateValueKind.Scalar, text: "Stanton", meaning: null },
      },
      {
        path: "locations[1].id",
        value: {
          kind: StateValueKind.Scalar,
          text: "Nyx_Levski",
          meaning: null,
        },
      },
      {
        path: "locations[1].name",
        value: { kind: StateValueKind.Scalar, text: "Levski", meaning: null },
      },
      { path: "jurisdiction", value: { kind: StateValueKind.Null } },
      {
        path: "is_armistice_zone",
        value: { kind: StateValueKind.Scalar, text: "true", meaning: null },
      },
    ]);
  });

  test("gives the meaning of a known raw value of the game", () => {
    const rows = getStateValueRows(CapabilityId.PlayerStatus, {
      vitals: null,
      vehicle: {
        master_mode: { mode: GameMasterMode.Scm, is_spooled: true },
        hydrogen_fuel: 0.25,
        shields: { total: 1, faces: [] },
        quantum_travel: { state: 99 },
      },
    });

    expect(rows).toEqual([
      { path: "vitals", value: { kind: StateValueKind.Null } },
      {
        path: "vehicle.master_mode.mode",
        value: { kind: StateValueKind.Scalar, text: "2", meaning: "SCM" },
      },
      {
        path: "vehicle.master_mode.is_spooled",
        value: { kind: StateValueKind.Scalar, text: "true", meaning: null },
      },
      // A ratio shows as it is
      {
        path: "vehicle.hydrogen_fuel",
        value: { kind: StateValueKind.Scalar, text: "0.25", meaning: null },
      },
      {
        path: "vehicle.shields.total",
        value: { kind: StateValueKind.Scalar, text: "1", meaning: null },
      },
      { path: "vehicle.shields.faces", value: { kind: StateValueKind.Empty } },
      // A value that the official enum does not know has no meaning
      {
        path: "vehicle.quantum_travel.state",
        value: { kind: StateValueKind.Scalar, text: "99", meaning: null },
      },
    ]);
  });

  test("gives the meanings only for the field of their state", () => {
    expect(
      getStateValueRows(CapabilityId.GameSession, {
        state: GameSessionState.InGame,
        game_mode: "",
      }),
    ).toEqual([
      {
        path: "state",
        value: {
          kind: StateValueKind.Scalar,
          text: "3",
          meaning: "Im Universum",
        },
      },
      {
        path: "game_mode",
        value: { kind: StateValueKind.Scalar, text: '""', meaning: null },
      },
    ]);
    expect(getStateValueRows(CapabilityId.WalletBalance, { state: 3 })).toEqual(
      [
        {
          path: "state",
          value: { kind: StateValueKind.Scalar, text: "3", meaning: null },
        },
      ],
    );
  });
});
