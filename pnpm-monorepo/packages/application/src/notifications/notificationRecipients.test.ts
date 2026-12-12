import { NOTIFICATION_KINDS } from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { NOTIFICATION_RECIPIENTS } from "./notificationRecipients.js";

test("each kind has one recipients function", () => {
  expect(Object.keys(NOTIFICATION_RECIPIENTS).toSorted()).toEqual(
    NOTIFICATION_KINDS.toSorted(),
  );
});
