import { prisma } from "@sam-monorepo/database";
import { EventActivityType, EventSource } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  getAccessManagers,
  NotificationKind,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createAccessGrants,
  eventAccessData,
  findAccessGrants,
} from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ConflictError, NotFoundError } from "../errors.js";
import { getEvent } from "../events/getEvent.js";
import { AccessErrorMessage } from "./accessErrors.js";
import {
  AccessManagersAction,
  updateAccessManagers,
} from "./updateAccessManagers.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

beforeEach(async () => {
  await truncateAllTables();
});

const createEventWithManagers = async ({
  isPublic = true,
  roleSeesEvent = false,
}: {
  readonly isPublic?: boolean;
  /** The role is a visibility role of the event */
  readonly roleSeesEvent?: boolean;
} = {}) => {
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
        isPublic,
        viewerRoleIds: roleSeesEvent ? [role.id] : [],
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

  await updateAccessManagers(context, actor, {
    item_kind: AccessItemKind.Event,
    item_id: event.id,
    action: AccessManagersAction.Add,
    citizen_ids: [newManager.id, existingManager.id, organizer.id],
    role_ids: [role.id],
  });
  const output = await getEvent(context, actor, { event_id: event.id });

  expect(output.owner).toEqual({ id: organizer.id, handle: "organizer" });
  expect(output.managers.map(({ id }) => id).toSorted()).toEqual(
    [existingManager.id, newManager.id].toSorted(),
  );
  expect(output.manager_role_ids).toEqual([role.id]);
  expect(notifications).toEqual([
    {
      type: NotificationKind.EventManagerAdded,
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
      updateAccessManagers(context, actor, {
        item_kind: AccessItemKind.Event,
        item_id: event.id,
        action: AccessManagersAction.Remove,
        ...input,
      }),
    ).rejects.toThrow(ConflictError);

  await updateAccessManagers(context, actor, {
    item_kind: AccessItemKind.Event,
    item_id: event.id,
    action: AccessManagersAction.Remove,
    citizen_ids: [existingManager.id],
    role_ids: [],
  });
  expect(
    (await getEvent(context, actor, { event_id: event.id })).managers,
  ).toEqual([]);
  expect(
    await prisma.eventActivity.findMany({
      where: { eventId: event.id, type: EventActivityType.MANAGER_REMOVED },
      select: { payload: true },
    }),
  ).toEqual([{ payload: { citizenId: existingManager.id } }]);
});

const findGrants = (eventId: string) =>
  findAccessGrants({ kind: AccessItemKind.Event, id: eventId });

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

/** A citizen without `event;manage`, optionally a member of the roles */
const createViewer = async (
  citizen: { readonly id: string; readonly handle: string | null } | null,
  roleIds: readonly string[] = [],
) => {
  const viewer =
    citizen ??
    (await prisma.citizen.create({
      data: { handle: "member" },
      select: { id: true, handle: true },
    }));

  return createTestActor({
    userId: `user-${viewer.id}`,
    citizen: viewer,
    permissionStrings: ["event;read"],
    roleIds: [...roleIds],
  });
};

test("a visibility role that also manages a restricted event stays in the visibility field and keeps seeing the event after its removal as a manager", async () => {
  const { role, event, actor } = await createEventWithManagers({
    isPublic: false,
    roleSeesEvent: true,
  });
  const member = await createViewer(null, [role.id]);
  const { context } = createTestApplicationContext();
  const input = {
    item_kind: AccessItemKind.Event as const,
    item_id: event.id,
    citizen_ids: [],
    role_ids: [role.id],
  };

  await updateAccessManagers(context, actor, {
    ...input,
    action: AccessManagersAction.Add,
  });
  expect(await getEvent(context, actor, { event_id: event.id })).toMatchObject({
    visibility_role_ids: [role.id],
    manager_role_ids: [role.id],
  });

  await updateAccessManagers(context, actor, {
    ...input,
    action: AccessManagersAction.Remove,
  });
  const grants = await findGrants(event.id);
  expect(grants).toContainEqual(roleGrant(role.id, AccessLevel.View));
  expect(grants).not.toContainEqual(roleGrant(role.id, AccessLevel.Manage));
  await expect(
    getEvent(context, member, { event_id: event.id }),
  ).resolves.toMatchObject({ id: event.id });
});

test("a manager role outside the visibility and a citizen manager lose the access to a restricted event with their removal", async () => {
  const { existingManager, role, event, actor } = await createEventWithManagers(
    { isPublic: false },
  );
  const member = await createViewer(null, [role.id]);
  const formerManager = await createViewer(existingManager);
  const { context } = createTestApplicationContext();
  const input = {
    item_kind: AccessItemKind.Event as const,
    item_id: event.id,
    citizen_ids: [existingManager.id],
    role_ids: [role.id],
  };

  await updateAccessManagers(context, actor, {
    ...input,
    citizen_ids: [],
    action: AccessManagersAction.Add,
  });
  for (const viewer of [member, formerManager])
    await expect(
      getEvent(context, viewer, { event_id: event.id }),
    ).resolves.toMatchObject({ id: event.id });

  await updateAccessManagers(context, actor, {
    ...input,
    action: AccessManagersAction.Remove,
  });
  expect(await findGrants(event.id)).toEqual([]);
  for (const viewer of [member, formerManager])
    await expect(
      getEvent(context, viewer, { event_id: event.id }),
    ).rejects.toThrow(NotFoundError);
});

test("a deleted citizen manager blocks no change, and a visibility role that the actor cannot see stays but cannot become a manager role", async () => {
  const { existingManager, newManager, event, actor } =
    await createEventWithManagers({ isPublic: false });
  const hiddenRole = await prisma.role.create({ data: { name: "Geheim" } });
  await createAccessGrants({ kind: AccessItemKind.Event, id: event.id }, [
    roleGrant(hiddenRole.id, AccessLevel.View),
  ]);
  await prisma.citizen.update({
    where: { id: existingManager.id },
    data: { deletedAt: TEST_NOW },
  });
  const { context } = createTestApplicationContext();
  const input = {
    item_kind: AccessItemKind.Event as const,
    item_id: event.id,
    action: AccessManagersAction.Add,
  };

  await updateAccessManagers(context, actor, {
    ...input,
    citizen_ids: [newManager.id],
    role_ids: [],
  });
  await expect(
    updateAccessManagers(context, actor, {
      ...input,
      citizen_ids: [],
      role_ids: [hiddenRole.id],
    }),
  ).rejects.toThrow(AccessErrorMessage.UnknownRole);

  const grants = await findGrants(event.id);
  expect(grants).toContainEqual(roleGrant(hiddenRole.id, AccessLevel.View));
  expect(grants).not.toContainEqual(
    roleGrant(hiddenRole.id, AccessLevel.Manage),
  );
  expect(getAccessManagers(grants).citizenIds.toSorted()).toEqual(
    [existingManager.id, newManager.id].toSorted(),
  );
});
