import {
  CapabilityId,
  GameMasterMode,
  GameSessionState,
  StateFieldContentKind,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { getStateValueRows } from "./stateValueRows";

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
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "Stanton",
          meaning: null,
        },
      },
      {
        path: "locations[0].name",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "Stanton",
          meaning: null,
        },
      },
      {
        path: "locations[1].id",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "Nyx_Levski",
          meaning: null,
        },
      },
      {
        path: "locations[1].name",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "Levski",
          meaning: null,
        },
      },
      // A part without data gives its fields
      { path: "jurisdiction.id", value: { kind: StateFieldContentKind.Null } },
      {
        path: "jurisdiction.name",
        value: { kind: StateFieldContentKind.Null },
      },
      {
        path: "is_armistice_zone",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "true",
          meaning: null,
        },
      },
    ]);
  });

  test("gives the meaning of a known raw value of the game", () => {
    const rows = getStateValueRows(CapabilityId.PlayerStatus, {
      tracked_contract: { title: null },
      weapons: null,
      vehicle: {
        master_mode: { mode: GameMasterMode.Scm, is_spooled: true },
        hydrogen_fuel: 0.25,
        shields: { total: 1, faces: [] },
        quantum_travel: { state: 99 },
      },
    });

    expect(rows.slice(0, 2)).toEqual([
      {
        path: "tracked_contract.title",
        value: { kind: StateFieldContentKind.Null },
      },
      {
        path: "weapons.settings.is_gimbal_locked",
        value: { kind: StateFieldContentKind.Null },
      },
    ]);
    // The number of the items of a list is not known
    expect(rows.map(({ path }) => path)).toContain("weapons.weapons");
    expect(rows.filter(({ path }) => path.startsWith("vehicle."))).toEqual([
      {
        path: "vehicle.master_mode.mode",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "2",
          meaning: "SCM",
        },
      },
      {
        path: "vehicle.master_mode.is_spooled",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "true",
          meaning: null,
        },
      },
      // A ratio shows as it is
      {
        path: "vehicle.hydrogen_fuel",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "0.25",
          meaning: null,
        },
      },
      {
        path: "vehicle.shields.total",
        value: { kind: StateFieldContentKind.Scalar, text: "1", meaning: null },
      },
      {
        path: "vehicle.shields.faces",
        value: { kind: StateFieldContentKind.Empty },
      },
      // A value that the official enum does not know has no meaning
      {
        path: "vehicle.quantum_travel.state",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: "99",
          meaning: null,
        },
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
          kind: StateFieldContentKind.Scalar,
          text: "3",
          meaning: "Im Universum",
        },
      },
      {
        path: "game_mode",
        value: {
          kind: StateFieldContentKind.Scalar,
          text: '""',
          meaning: null,
        },
      },
    ]);
    expect(getStateValueRows(CapabilityId.WalletBalance, { state: 3 })).toEqual(
      [
        {
          path: "state",
          value: {
            kind: StateFieldContentKind.Scalar,
            text: "3",
            meaning: null,
          },
        },
      ],
    );
  });
});
