import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  NotificationKind,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createAccessGrants, eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ValidationError } from "../errors.js";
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
  ).toEqual([NotificationKind.EventRescheduled]);
  expect(await update({ end_time: hoursFromNow(5) })).toEqual([
    NotificationKind.EventUpdated,
  ]);
  expect(await update({ start_time: hoursFromNow(1), name: "Neu" })).toEqual([
    NotificationKind.EventRescheduled,
    NotificationKind.EventUpdated,
  ]);
});

test("the visibility and the managers of an event are separate: a manager role can be a visibility role, and a restricted event needs a visibility role", async () => {
  const organizer = await prisma.citizen.create({
    data: { handle: "organizer" },
    select: { id: true, handle: true },
  });
  const [viewerRole, managerRole] = await Promise.all(
    ["Mitglied", "Leitung"].map((name) =>
      prisma.role.create({ data: { name } }),
    ),
  );
  const actor = createTestActor({
    userId: `user-${organizer.id}`,
    citizen: organizer,
    permissionStrings: ["event;read", "otherRole;read;roleId=*"],
  });
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: hoursFromNow(1),
      endTime: hoursFromNow(3),
      ...eventAccessData({
        ownerId: organizer.id,
        isPublic: false,
        viewerRoleIds: [viewerRole!.id],
      }),
    },
  });
  await createAccessGrants({ kind: AccessItemKind.Event, id: event.id }, [
    {
      grantee: { kind: AccessGranteeKind.Role, roleId: managerRole!.id },
      level: AccessLevel.Manage,
    },
  ]);
  const { context } = createTestApplicationContext();
  const updateVisibility = (roleIds: string[]) =>
    updateEvent(context, actor, {
      event_id: event.id,
      visibility: EventVisibilityType.Restricted,
      visibility_role_ids: roleIds,
    });

  const { event: withManagerRole } = await updateVisibility([
    viewerRole!.id,
    managerRole!.id,
  ]);
  expect(withManagerRole.visibility_role_ids.toSorted()).toEqual(
    [viewerRole!.id, managerRole!.id].toSorted(),
  );
  expect(withManagerRole.manager_role_ids).toEqual([managerRole!.id]);

  const { event: withoutManagerRole } = await updateVisibility([
    viewerRole!.id,
  ]);
  expect(withoutManagerRole).toMatchObject({
    visibility_role_ids: [viewerRole!.id],
    manager_role_ids: [managerRole!.id],
  });

  await expect(updateVisibility([])).rejects.toThrow(ValidationError);
});
