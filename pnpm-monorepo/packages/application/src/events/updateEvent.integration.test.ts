import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  EventSource,
} from "@sam-monorepo/database/client";
import { beforeEach, expect, test } from "vitest";
import { eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { EventVisibilityType } from "./eventOutput.js";
import { updateEvent, type UpdateEventInput } from "./updateEvent.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

const hoursFromNow = (hours: number) =>
  new Date(TEST_NOW.getTime() + hours * HOUR_IN_MILLISECONDS);

beforeEach(async () => {
  await truncateAllTables();
});

test("a new start sends rescheduled, the other changes send updated", async () => {
  const organizer = await prisma.citizen.create({
    data: { handle: "organizer" },
    select: { id: true, handle: true },
  });
  const actor = createTestActor({
    userId: `user-${organizer.id}`,
    citizen: organizer,
    permissionStrings: ["event;read"],
  });
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: hoursFromNow(1),
      endTime: hoursFromNow(3),
      ...eventAccessData({ ownerId: organizer.id }),
    },
  });

  const update = async (input: Omit<UpdateEventInput, "event_id">) => {
    const { context, notifications } = createTestApplicationContext();
    await updateEvent(context, actor, { event_id: event.id, ...input });

    return notifications.map((notification) => notification.type);
  };

  expect(
    await update({ start_time: hoursFromNow(2), end_time: hoursFromNow(4) }),
  ).toEqual(["EventRescheduled"]);
  expect(await update({ end_time: hoursFromNow(5) })).toEqual(["EventUpdated"]);
  expect(await update({ start_time: hoursFromNow(1), name: "Neu" })).toEqual([
    "EventRescheduled",
    "EventUpdated",
  ]);
});

test("a restricted event with a manager role as its only role stays changeable", async () => {
  const organizer = await prisma.citizen.create({
    data: { handle: "organizer" },
    select: { id: true, handle: true },
  });
  const managerRole = await prisma.role.create({ data: { name: "Leitung" } });
  const actor = createTestActor({
    userId: `user-${organizer.id}`,
    citizen: organizer,
    permissionStrings: ["event;read"],
  });
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: hoursFromNow(1),
      endTime: hoursFromNow(3),
      createdById: organizer.id,
      ownerId: organizer.id,
      accessGrants: {
        create: {
          granteeKind: AccessGrantGranteeKind.role,
          granteeRoleId: managerRole.id,
          level: AccessGrantLevel.manage,
        },
      },
    },
  });
  const { context } = createTestApplicationContext();

  const { event: renamed } = await updateEvent(context, actor, {
    event_id: event.id,
    name: "Neu",
  });
  expect(renamed).toMatchObject({ name: "Neu", visibility: "restricted" });

  const { event: restricted } = await updateEvent(context, actor, {
    event_id: event.id,
    visibility: EventVisibilityType.Restricted,
    visibility_role_ids: [],
  });
  expect(restricted).toMatchObject({
    visibility: "restricted",
    visibility_role_ids: [],
    manager_role_ids: [managerRole.id],
  });
});
