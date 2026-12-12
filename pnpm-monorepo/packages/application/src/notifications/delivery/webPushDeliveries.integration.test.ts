import { prisma } from "@sam-monorepo/database";
import {
  AuditEventType,
  NotificationSettingType,
  SettingFamily,
  WebPushPruneReason,
  getSettingFamilyKey,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  findWebPushDeliveries,
  pruneWebPushSubscriptions,
} from "./webPushDeliveries.js";

const FIREFOX_USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64; rv:144.0) Gecko/20100101 Firefox/144.0";

beforeEach(async () => {
  await truncateAllTables();
});

const createSubscription = (
  handle: string,
  endpoint: string,
  userAgent: string | null,
) =>
  prisma.webPushSubscription.create({
    data: {
      citizen: { create: { handle } },
      endpoint,
      p256dh: "p256dh",
      auth: "auth",
      userAgent,
    },
    select: { id: true, citizenId: true },
  });

describe("findWebPushDeliveries", () => {
  test("a citizen gets web pushes only for the types that are switched on, and only to the allowed endpoints", async () => {
    const receiver = await prisma.citizen.create({
      data: {
        handle: "receiver",
        settings: {
          create: {
            key: getSettingFamilyKey(
              SettingFamily.WebPushNotification,
              NotificationSettingType.TaskCreated,
            ),
            value: false,
          },
        },
      },
    });
    const keys = { p256dh: "p256dh", auth: "auth" };
    const allowed = await prisma.webPushSubscription.create({
      data: {
        citizenId: receiver.id,
        endpoint: "https://fcm.googleapis.com/fcm/send/allowed",
        ...keys,
      },
      select: { id: true, endpoint: true },
    });
    await prisma.webPushSubscription.create({
      data: {
        citizenId: receiver.id,
        endpoint: "https://localhost/push",
        ...keys,
      },
    });
    const eventDraft = {
      receiverId: receiver.id,
      notificationType: "event_created",
    };
    const { context } = createTestApplicationContext();

    await expect(
      findWebPushDeliveries(context, [
        eventDraft,
        { receiverId: receiver.id, notificationType: "task_created" },
      ]),
    ).resolves.toEqual([
      { draft: eventDraft, subscription: { ...allowed, keys } },
    ]);
  });
});

describe("pruneWebPushSubscriptions", () => {
  test("deletes the subscriptions and writes each deleted subscription to the audit event", async () => {
    const expired = await createSubscription(
      "expired",
      "https://push.example.com/send/expired",
      FIREFOX_USER_AGENT,
    );
    const notFound = await createSubscription(
      "not-found",
      "https://push.example.com/send/not-found",
      null,
    );
    const kept = await createSubscription(
      "kept",
      "https://push.example.com/send/kept",
      null,
    );
    const { context, auditEvents } = createTestApplicationContext();

    const { count } = await pruneWebPushSubscriptions(context, {
      subscriptions: [
        { subscriptionId: expired.id, statusCode: 410 },
        { subscriptionId: notFound.id, statusCode: 404 },
        { subscriptionId: "gone-already", statusCode: 410 },
      ],
      reason: WebPushPruneReason.Expired,
    });

    expect(count).toBe(2);
    await expect(
      prisma.webPushSubscription.findMany({ select: { id: true } }),
    ).resolves.toEqual([{ id: kept.id }]);
    expect(auditEvents).toEqual([
      {
        type: AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2,
        data: {
          reason: WebPushPruneReason.Expired,
          subscriptions: expect.arrayContaining([
            {
              subscriptionId: expired.id,
              citizenId: expired.citizenId,
              userAgent: FIREFOX_USER_AGENT,
              statusCode: 410,
            },
            {
              subscriptionId: notFound.id,
              citizenId: notFound.citizenId,
              userAgent: null,
              statusCode: 404,
            },
          ]),
        },
        createdById: null,
      },
    ]);
    expect(auditEvents[0]!.data).toHaveProperty("subscriptions.length", 2);
  });

  test("writes no audit event when all subscriptions are gone", async () => {
    const { context, auditEvents } = createTestApplicationContext();

    const { count } = await pruneWebPushSubscriptions(context, {
      subscriptions: [{ subscriptionId: "gone-already", statusCode: 410 }],
      reason: WebPushPruneReason.Invalid,
    });

    expect(count).toBe(0);
    expect(auditEvents).toEqual([]);
  });
});
