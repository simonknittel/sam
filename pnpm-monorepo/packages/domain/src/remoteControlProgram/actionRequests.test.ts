import { describe, expect, test } from "vitest";
import { isHoldTimeAllowed } from "./actionRequests.js";
import {
  ACTION_CAPABILITY_IDS,
  CapabilityId,
  READABLE_CAPABILITY_IDS,
} from "./catalog.js";
import { isActionRuleOn, type AnnounceContent } from "./protocol.js";

describe("isHoldTimeAllowed", () => {
  test.each([
    ["an action without a hold time", "v_lights_on", null, true],
    ["a holdable action with a hold time", "v_invoke_ping", 500, true],
    [
      "an action that is not holdable with a hold time",
      "v_lights_on",
      500,
      false,
    ],
    ["an unknown action with a hold time", "does_not_exist", 500, false],
  ])("%s", (_, actionName, holdMilliseconds, isAllowed) => {
    expect(isHoldTimeAllowed(actionName, holdMilliseconds)).toBe(isAllowed);
  });
});

describe("isActionRuleOn", () => {
  const createAnnouncement = (
    actionRules: AnnounceContent["local_access_layer"]["action_rules"],
  ): AnnounceContent => ({
    connectors: [],
    local_access_layer: {
      capability_rules: [],
      connector_rules: [],
      action_rules: actionRules,
    },
  });

  test.each([
    ["no rules", [], false],
    [
      "the rule off",
      [{ capability_id: CapabilityId.GameActions, is_on: false }],
      false,
    ],
    [
      "the rule on",
      [{ capability_id: CapabilityId.GameActions, is_on: true }],
      true,
    ],
  ] as const)("%s", (_, actionRules, isOn) => {
    expect(
      isActionRuleOn(
        createAnnouncement([...actionRules]),
        CapabilityId.GameActions,
      ),
    ).toBe(isOn);
  });
});

test("a capability is either readable or an action", () => {
  expect(READABLE_CAPABILITY_IDS).not.toContain(CapabilityId.GameActions);
  expect(READABLE_CAPABILITY_IDS).toContain(CapabilityId.LogEntries);
  expect(
    READABLE_CAPABILITY_IDS.filter((capabilityId) =>
      (ACTION_CAPABILITY_IDS as readonly CapabilityId[]).includes(capabilityId),
    ),
  ).toEqual([]);
});
