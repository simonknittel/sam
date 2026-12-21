import { expect, test } from "vitest";
import { isHoldTimeAllowed } from "./actionRequests.js";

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
])("isHoldTimeAllowed: %s", (_, actionName, holdMilliseconds, isAllowed) => {
  expect(isHoldTimeAllowed(actionName, holdMilliseconds)).toBe(isAllowed);
});
