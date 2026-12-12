import {
  NotificationKind,
  WEB_PUSH_CONFIRMATION_TRIGGER,
} from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { LEGACY_TRIGGER_TYPES } from "./legacyTriggerTypes";
import { parseRouterRequest } from "./routerRequest";

const REQUEST_ID = "tz4a98xxat96iws9zmbrgj3a";
const EVENT_ID = "clhaw95yi0000jr08ybuvy137";

test("a trigger with a kind gives its parsed payload", () => {
  expect(
    parseRouterRequest({
      type: NotificationKind.EventCreated,
      payload: { eventId: EVENT_ID, actorCitizenId: null, unknownField: 1 },
      requestId: REQUEST_ID,
    }),
  ).toEqual({
    requestId: REQUEST_ID,
    trigger: {
      type: NotificationKind.EventCreated,
      payload: { eventId: EVENT_ID, actorCitizenId: null },
    },
  });
});

test("a trigger of the previous release gives the new type", () => {
  expect(
    parseRouterRequest({
      type: "ProfitDistributionPayoutStarted",
      payload: { cycleId: EVENT_ID },
      requestId: REQUEST_ID,
    }).trigger,
  ).toEqual({
    type: NotificationKind.SincomePayoutStarted,
    payload: { cycleId: EVENT_ID },
  });
  expect(
    parseRouterRequest({
      type: "WebPushSubscribed",
      payload: { subscriptionId: REQUEST_ID },
      requestId: REQUEST_ID,
    }).trigger.type,
  ).toBe(WEB_PUSH_CONFIRMATION_TRIGGER);
});

test("each kind has a legacy type", () => {
  expect(new Set(LEGACY_TRIGGER_TYPES.values())).toEqual(
    new Set([
      ...Object.values(NotificationKind),
      WEB_PUSH_CONFIRMATION_TRIGGER,
    ]),
  );
});

test("an unknown type or an invalid payload throws", () => {
  expect(() =>
    parseRouterRequest({
      type: "constructor",
      payload: {},
      requestId: REQUEST_ID,
    }),
  ).toThrow("Unknown notification type");
  expect(() =>
    parseRouterRequest({
      type: NotificationKind.EventCreated,
      payload: { eventId: "not-an-id" },
      requestId: REQUEST_ID,
    }),
  ).toThrow();
});
