import {
  CapabilityId,
  type GameActionName,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { GameConnectionStatus } from "../runtime/gameConnectionStatus";
import { SAMPLE_PLAYER_STATUS } from "../runtime/sampleStates";
import type { PlayerStatusState } from "../runtime/usePlayerStatusState";
import { planAllKeyPress, type AllKeyCitizen } from "./allKey";

const SAMPLE_VEHICLE = SAMPLE_PLAYER_STATUS.vehicle!;

const createPlayerStatus = (
  vehicle: Partial<VehicleStatus> | null,
): PlayerStatusState =>
  ({
    capability_id: CapabilityId.PlayerStatus,
    value: {
      ...SAMPLE_PLAYER_STATUS,
      vehicle: vehicle && { ...SAMPLE_VEHICLE, ...vehicle },
    },
  }) as unknown as PlayerStatusState;

interface TestCitizen extends AllKeyCitizen {
  readonly citizenId: string;
}

const createCitizen = (
  citizenId: string,
  playerStatus: PlayerStatusState | null,
  fields: Partial<AllKeyCitizen> = {},
): TestCitizen => ({
  citizenId,
  status: GameConnectionStatus.Live,
  canRequestAction: () => true,
  playerStatus,
  ...fields,
});

const LIGHTS_ON = createPlayerStatus({ has_lights_on: true });
const LIGHTS_OFF = createPlayerStatus({ has_lights_on: false });

const listRequests = (
  actionName: GameActionName,
  holdMilliseconds: number | null,
  citizens: readonly TestCitizen[],
) =>
  planAllKeyPress(actionName, holdMilliseconds, citizens).requests.map(
    ({ citizen, actionName: requestedActionName }) =>
      `${citizen.citizenId} ${requestedActionName}`,
  );

const listTargetIds = (
  press: ReturnType<typeof planAllKeyPress<TestCitizen>>,
) => press.targets.map(({ citizenId }) => citizenId);

test("the targets are the citizens for whom a single key works", () => {
  expect(
    listTargetIds(
      planAllKeyPress("v_lights", null, [
        createCitizen("live", LIGHTS_OFF),
        createCitizen("old", LIGHTS_OFF, {
          status: GameConnectionStatus.Stale,
        }),
        createCitizen("menu", LIGHTS_OFF, {
          status: GameConnectionStatus.NotInUniverse,
        }),
        createCitizen("without_grant", LIGHTS_OFF, {
          canRequestAction: () => false,
        }),
        createCitizen("on_foot", createPlayerStatus(null)),
      ]),
    ),
  ).toEqual(["live"]);
});

describe("a switch gets one position for all targets", () => {
  test("on when one target has it off", () => {
    const citizens = [
      createCitizen("off", LIGHTS_OFF),
      createCitizen("on", LIGHTS_ON),
    ];

    expect(listRequests("v_lights", null, citizens)).toEqual([
      "off v_lights_on",
    ]);
    expect(planAllKeyPress("v_lights", null, citizens).isOn).toBe(false);
  });

  test("a citizen with an unknown position is not a target", () => {
    const citizens = [
      createCitizen("on", LIGHTS_ON),
      createCitizen("unknown", null),
    ];
    const press = planAllKeyPress("v_lights", null, citizens);

    expect(listTargetIds(press)).toEqual(["on"]);
    expect(press.isOn).toBe(true);
    expect(listRequests("v_lights", null, citizens)).toEqual([
      "on v_lights_off",
    ]);
  });

  test("a grant for the toggle only gets the toggle", () => {
    expect(
      listRequests("v_lights", null, [
        createCitizen("off", LIGHTS_OFF, {
          canRequestAction: (actionName) => actionName === "v_lights",
        }),
      ]),
    ).toEqual(["off v_lights"]);
  });

  test("off when all targets have it on", () => {
    const citizens = [
      createCitizen("first", LIGHTS_ON),
      createCitizen("second", LIGHTS_ON),
    ];

    expect(listRequests("v_lights", null, citizens)).toEqual([
      "first v_lights_off",
      "second v_lights_off",
    ]);
    expect(planAllKeyPress("v_lights", null, citizens).isOn).toBe(true);
  });

  test("a control with only a toggle gets the toggle", () => {
    const createEsp = (isEnabled: boolean) =>
      createPlayerStatus({
        flight_settings: {
          ...SAMPLE_VEHICLE.flight_settings,
          esp: { is_enabled: isEnabled, is_active: isEnabled },
        },
      });

    expect(
      listRequests("v_ifcs_toggle_esp", null, [
        createCitizen("off", createEsp(false)),
        createCitizen("on", createEsp(true)),
      ]),
    ).toEqual(["off v_ifcs_toggle_esp"]);
  });
});

test("an action for one position goes only to the targets without it", () => {
  expect(
    listRequests("v_lights_on", null, [
      createCitizen("off", LIGHTS_OFF),
      createCitizen("on", LIGHTS_ON),
      createCitizen("unknown", null),
    ]),
  ).toEqual(["off v_lights_on", "unknown v_lights_on"]);
});

test("an action without a position and a held action go to all targets", () => {
  const citizens = [
    createCitizen("first", LIGHTS_ON),
    createCitizen("second", LIGHTS_OFF),
  ];

  expect(listRequests("v_self_destruct", null, citizens)).toEqual([
    "first v_self_destruct",
    "second v_self_destruct",
  ]);
  expect(listRequests("v_lights", 2_000, citizens)).toEqual([
    "first v_lights",
    "second v_lights",
  ]);
});
