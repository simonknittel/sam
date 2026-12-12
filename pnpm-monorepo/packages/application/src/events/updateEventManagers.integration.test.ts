import { prisma } from "@sam-monorepo/database";
import { EventActivityType, EventSource } from "@sam-monorepo/database/client";
import { AuditEventType } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ConflictError } from "../errors.js";
import {
  EventManagersAction,
  updateEventManagers,
} from "./updateEventManagers.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

beforeEach(async () => {
  await truncateAllTables();
});

const createEventWithManagers = async () => {
  const [organizer, existingManager, newManager] = await Promise.all(
    ["organizer", "existing", "new"].map((handle) =>
      prisma.citizen.create({
        data: { handle },
        select: { id: true, handle: true },
      }),
    ),
  );
  const role = await prisma.role.create({ data: { name: "Flugleitung" } });
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
      ...eventAccessData({
        ownerId: organizer!.id,
        managerIds: [existingManager!.id],
      }),
    },
  });
  const actor = createTestActor({
    userId: `user-${organizer!.id}`,
    citizen: organizer,
    permissionStrings: ["event;read", `otherRole;read;roleId=${role.id}`],
  });

  return {
    organizer: organizer!,
    existingManager: existingManager!,
    newManager: newManager!,
    role,
    event,
    actor,
  };
};

test("add skips the owner and the existing managers and notifies only the new citizen managers", async () => {
  const { organizer, existingManager, newManager, role, event, actor } =
    await createEventWithManagers();
  const { context, notifications, auditEvents } =
    createTestApplicationContext();

  const output = await updateEventManagers(context, actor, {
    event_id: event.id,
    action: EventManagersAction.Add,
    citizen_ids: [newManager.id, existingManager.id, organizer.id],
    role_ids: [role.id],
  });

  expect(output.owner).toEqual({ id: organizer.id, handle: "organizer" });
  expect(output.managers.map(({ id }) => id).toSorted()).toEqual(
    [existingManager.id, newManager.id].toSorted(),
  );
  expect(output.manager_role_ids).toEqual([role.id]);
  expect(notifications).toEqual([
    {
      type: "EventManagerAdded",
      payload: { eventId: event.id, citizenId: newManager.id },
    },
  ]);
  expect(
    (
      await prisma.eventActivity.findMany({
        where: { eventId: event.id, type: EventActivityType.MANAGER_ADDED },
        select: { payload: true },
      })
    ).map(({ payload }) => payload),
  ).toEqual(
    expect.arrayContaining([{ citizenId: newManager.id }, { roleId: role.id }]),
  );
  expect(auditEvents.map(({ type }) => type)).toEqual([
    AuditEventType.ACCESS_GRANTS_REPLACED,
  ]);
});

test("remove refuses a citizen or a role that is not a manager, and the owner", async () => {
  const { organizer, existingManager, newManager, role, event, actor } =
    await createEventWithManagers();
  const { context } = createTestApplicationContext();

  for (const input of [
    { citizen_ids: [existingManager.id, newManager.id], role_ids: [] },
    { citizen_ids: [existingManager.id], role_ids: [role.id] },
    { citizen_ids: [organizer.id], role_ids: [] },
  ])
    await expect(
      updateEventManagers(context, actor, {
        event_id: event.id,
        action: EventManagersAction.Remove,
        ...input,
      }),
    ).rejects.toThrow(ConflictError);

  const output = await updateEventManagers(context, actor, {
    event_id: event.id,
    action: EventManagersAction.Remove,
    citizen_ids: [existingManager.id],
    role_ids: [],
  });
  expect(output.managers).toEqual([]);
  expect(
    await prisma.eventActivity.findMany({
      where: { eventId: event.id, type: EventActivityType.MANAGER_REMOVED },
      select: { payload: true },
    }),
  ).toEqual([{ payload: { citizenId: existingManager.id } }]);
});
