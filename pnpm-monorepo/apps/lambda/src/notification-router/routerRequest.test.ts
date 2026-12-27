import { NotificationKind } from "@sam-monorepo/domain";
import { expect, test } from "vitest";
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
