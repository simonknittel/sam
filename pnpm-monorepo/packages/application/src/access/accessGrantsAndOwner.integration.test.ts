import { prisma } from "@sam-monorepo/database";
import {
  EventActivityType,
  EventSource,
  EventTemplateAccessType,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  addAccessManagers,
  AuditEventType,
  getAccessManagers,
  removeAccessManagers,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import type { Actor } from "../actor.js";
import { ForbiddenError } from "../errors.js";
import { AccessErrorMessage } from "./accessErrors.js";
import {
  ACCESS_GRANT_SELECT,
  buildAccessGrantItemWhere,
  toAccessGrantCreateData,
  toAccessGrants,
  type AccessGrantItem,
} from "./accessGrantRows.js";
import { changeAccessGrants } from "./changeAccessGrants.js";
import { transferAccessOwner } from "./transferAccessOwner.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

beforeEach(async () => {
  await truncateAllTables();
});

const createCitizen = (handle: string, deletedAt: Date | null = null) =>
  prisma.citizen.create({
    data: { handle, deletedAt },
    select: { id: true, handle: true },
  });

const actorOf = (
  citizen: { readonly id: string; readonly handle: string | null },
  permissionStrings: readonly string[],
  roleIds: readonly string[] = [],
): Actor =>
  createTestActor({
    userId: `user-${citizen.id}`,
    citizen,
    permissionStrings,
    roleIds,
  });

const findGrants = async (item: AccessGrantItem) =>
  toAccessGrants(
    await prisma.accessGrant.findMany({
      where: buildAccessGrantItemWhere(item),
      select: ACCESS_GRANT_SELECT,
    }),
  );

const createGrants = (
  item: AccessGrantItem,
  grants: Parameters<typeof toAccessGrantCreateData>[1][],
) =>
  prisma.accessGrant.createMany({
    data: grants.map((grant) => toAccessGrantCreateData(item, grant, null)),
  });

const createFutureEvent = (data: {
  readonly ownerId: string | null;
  readonly createdById?: string | null;
}) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
      ...data,
    },
    select: { id: true },
  });

describe("changeAccessGrants", () => {
  test("a member of a role with a Manage grant changes the role grants of a template and keeps the other grants", async () => {
    const [owner, manager, sharedCitizen] = await Promise.all([
      createCitizen("owner"),
      createCitizen("manager"),
      createCitizen("shared"),
    ]);
    const [managerRole, viewRole] = await Promise.all([
      prisma.role.create({ data: { name: "Leitung" } }),
      prisma.role.create({ data: { name: "Logistik" } }),
    ]);
    const template = await prisma.eventTemplate.create({
      data: { name: "Vorlage", ownerId: owner.id },
      select: { id: true },
    });
    const item = {
      kind: AccessItemKind.EventTemplate,
      id: template.id,
    } as const;
    const citizenGrant = {
      grantee: {
        kind: AccessGranteeKind.Citizen,
        citizenId: sharedCitizen.id,
      },
      level: AccessLevel.Edit,
    } as const;
    const managerRoleGrant = {
      grantee: { kind: AccessGranteeKind.Role, roleId: managerRole.id },
      level: AccessLevel.Manage,
    } as const;
    await createGrants(item, [citizenGrant, managerRoleGrant]);
    const { context, auditEvents } = createTestApplicationContext();
    const viewRoleGrant = {
      grantee: { kind: AccessGranteeKind.Role, roleId: viewRole.id },
      level: AccessLevel.View,
    } as const;

    await changeAccessGrants(
      context,
      actorOf(
        manager,
        ["event;read", "eventTemplateShare;manage", "otherRole;read;roleId=*"],
        [managerRole.id],
      ),
      item,
      ({ grants }) => [...grants, viewRoleGrant],
    );

    expect(await findGrants(item)).toEqual(
      expect.arrayContaining([citizenGrant, managerRoleGrant, viewRoleGrant]),
    );
    expect(await findGrants(item)).toHaveLength(3);
    expect(
      await prisma.eventTemplateRoleAccess.findMany({
        where: { templateId: template.id },
        select: { roleId: true, type: true },
      }),
    ).toEqual([{ roleId: viewRole.id, type: EventTemplateAccessType.READ }]);
    expect(auditEvents).toMatchObject([
      { type: AuditEventType.ACCESS_GRANTS_REPLACED },
    ]);

    /** Without the share permission, the Manage grant does not change access */
    await expect(
      changeAccessGrants(
        context,
        actorOf(manager, ["event;read"], [managerRole.id]),
        item,
        () => [],
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  test("a member of a role with a Manage grant changes the managers of an event: each citizen and each role gets an activity entry, only each new citizen a notification", async () => {
    const [owner, roleManager, newManager] = await Promise.all([
      createCitizen("owner"),
      createCitizen("role-manager"),
      createCitizen("new-manager"),
    ]);
    const [managerRole, otherRole] = await Promise.all([
      prisma.role.create({ data: { name: "Leitung" } }),
      prisma.role.create({ data: { name: "Logistik" } }),
    ]);
    const event = await createFutureEvent({ ownerId: owner.id });
    const item = { kind: AccessItemKind.Event, id: event.id } as const;
    await createGrants(item, [
      {
        grantee: { kind: AccessGranteeKind.Role, roleId: managerRole.id },
        level: AccessLevel.Manage,
      },
    ]);
    const actor = actorOf(
      roleManager,
      ["event;read", "otherRole;read;roleId=*"],
      [managerRole.id],
    );
    const { context, notifications } = createTestApplicationContext();

    await changeAccessGrants(context, actor, item, ({ grants }) =>
      addAccessManagers(grants, {
        citizenIds: [newManager.id, roleManager.id],
        roleIds: [otherRole.id],
      }),
    );
    await changeAccessGrants(context, actor, item, ({ grants }) =>
      removeAccessManagers(grants, {
        citizenIds: [newManager.id],
        roleIds: [otherRole.id],
      }),
    );

    expect(getAccessManagers(await findGrants(item))).toEqual({
      citizenIds: [roleManager.id],
      roleIds: [managerRole.id],
    });
    const activities = await prisma.eventActivity.findMany({
      where: { eventId: event.id },
      select: { type: true, citizenId: true, payload: true },
    });
    expect(activities).toHaveLength(5);
    expect(activities).toEqual(
      expect.arrayContaining([
        {
          type: EventActivityType.MANAGER_ADDED,
          citizenId: roleManager.id,
          payload: { citizenId: newManager.id },
        },
        {
          type: EventActivityType.MANAGER_ADDED,
          citizenId: roleManager.id,
          payload: { citizenId: roleManager.id },
        },
        {
          type: EventActivityType.MANAGER_ADDED,
          citizenId: roleManager.id,
          payload: { roleId: otherRole.id },
        },
        {
          type: EventActivityType.MANAGER_REMOVED,
          citizenId: roleManager.id,
          payload: { citizenId: newManager.id },
        },
        {
          type: EventActivityType.MANAGER_REMOVED,
          citizenId: roleManager.id,
          payload: { roleId: otherRole.id },
        },
      ]),
    );
    expect(notifications).toEqual([
      {
        type: "EventManagerAdded",
        payload: { eventId: event.id, citizenId: newManager.id },
      },
    ]);
  });
});

describe("transferAccessOwner", () => {
  test("the owner transfers an event, a manager cannot", async () => {
    const [owner, manager, newOwner] = await Promise.all([
      createCitizen("owner"),
      createCitizen("manager"),
      createCitizen("new-owner"),
    ]);
    const event = await createFutureEvent({
      ownerId: owner.id,
      createdById: owner.id,
    });
    await createGrants({ kind: AccessItemKind.Event, id: event.id }, [
      {
        grantee: { kind: AccessGranteeKind.Citizen, citizenId: manager.id },
        level: AccessLevel.Manage,
      },
    ]);
    const { context, auditEvents } = createTestApplicationContext();
    const input = {
      item_kind: AccessItemKind.Event,
      item_id: event.id,
      new_owner_id: newOwner.id,
    } as const;

    await expect(
      transferAccessOwner(context, actorOf(manager, ["event;read"]), input),
    ).rejects.toThrow(ForbiddenError);

    const ownerActor = actorOf(owner, ["event;read"]);
    await transferAccessOwner(context, ownerActor, input);

    const stored = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      select: { ownerId: true, managers: { select: { id: true } } },
    });
    expect(stored.ownerId).toBe(newOwner.id);
    expect(stored.managers.map(({ id }) => id).toSorted()).toEqual(
      [manager.id, newOwner.id].toSorted(),
    );
    expect(auditEvents).toEqual([
      {
        type: AuditEventType.ACCESS_OWNER_TRANSFERRED,
        data: {
          itemKind: AccessItemKind.Event,
          itemId: event.id,
          previousOwnerId: owner.id,
          newOwnerId: newOwner.id,
          eventId: event.id,
        },
        createdById: ownerActor.userId,
      },
    ]);
  });

  test("a transfer removes the Manage grant of the new owner, also in the old storage, and keeps the other grants", async () => {
    const [owner, manager, newOwner] = await Promise.all([
      createCitizen("owner"),
      createCitizen("manager"),
      createCitizen("new-owner"),
    ]);
    const event = await createFutureEvent({
      ownerId: owner.id,
      createdById: owner.id,
    });
    const task = await prisma.task.create({
      data: {
        title: "Frachter eskortieren",
        visibility: TaskVisibility.PUBLIC,
        rewardType: TaskRewardType.TEXT,
        rewardTypeTextValue: "Ruhm",
        ownerId: owner.id,
      },
      select: { id: true },
    });
    const eventItem = { kind: AccessItemKind.Event, id: event.id } as const;
    const taskItem = { kind: AccessItemKind.Task, id: task.id } as const;
    const managerGrant = {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: manager.id },
      level: AccessLevel.Manage,
    } as const;
    const newOwnerGrant = {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: newOwner.id },
      level: AccessLevel.Manage,
    } as const;
    const everyoneGrant = {
      grantee: { kind: AccessGranteeKind.Everyone },
      level: AccessLevel.View,
    } as const;
    await createGrants(eventItem, [managerGrant, newOwnerGrant, everyoneGrant]);
    await createGrants(taskItem, [managerGrant, newOwnerGrant]);
    const { context, auditEvents } = createTestApplicationContext();
    const actor = actorOf(owner, ["event;read", "task;read"]);

    await transferAccessOwner(context, actor, {
      item_kind: AccessItemKind.Event,
      item_id: event.id,
      new_owner_id: newOwner.id,
    });
    await transferAccessOwner(context, actor, {
      item_kind: AccessItemKind.Task,
      item_id: task.id,
      new_owner_id: newOwner.id,
    });

    expect(await findGrants(eventItem)).toEqual(
      expect.arrayContaining([managerGrant, everyoneGrant]),
    );
    expect(await findGrants(eventItem)).toHaveLength(2);
    expect(await findGrants(taskItem)).toEqual([managerGrant]);
    const stored = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      select: { ownerId: true, managers: { select: { id: true } } },
    });
    expect(stored.ownerId).toBe(newOwner.id);
    expect(stored.managers.map(({ id }) => id).toSorted()).toEqual(
      [manager.id, newOwner.id].toSorted(),
    );
    expect(
      auditEvents
        .filter(({ type }) => type === AuditEventType.ACCESS_GRANTS_REPLACED)
        .map(({ data }) => data),
    ).toEqual([
      expect.objectContaining({
        itemKind: AccessItemKind.Event,
        itemId: event.id,
        grants: expect.not.arrayContaining([
          expect.objectContaining({ citizenId: newOwner.id }),
        ]),
      }),
      expect.objectContaining({
        itemKind: AccessItemKind.Task,
        itemId: task.id,
      }),
    ]);
  });

  test("a template transfer also writes the old owner column, and the new owner must not be deleted", async () => {
    const [owner, newOwner, deletedCitizen] = await Promise.all([
      createCitizen("owner"),
      createCitizen("new-owner"),
      createCitizen("deleted", TEST_NOW),
    ]);
    const template = await prisma.eventTemplate.create({
      data: { name: "Vorlage", ownerId: owner.id, ownedById: owner.id },
      select: { id: true },
    });
    const { context } = createTestApplicationContext();
    const actor = actorOf(owner, ["event;read"]);

    await expect(
      transferAccessOwner(context, actor, {
        item_kind: AccessItemKind.EventTemplate,
        item_id: template.id,
        new_owner_id: deletedCitizen.id,
      }),
    ).rejects.toThrow(AccessErrorMessage.OwnerNotFound);

    await transferAccessOwner(context, actor, {
      item_kind: AccessItemKind.EventTemplate,
      item_id: template.id,
      new_owner_id: newOwner.id,
    });
    expect(
      await prisma.eventTemplate.findUniqueOrThrow({
        where: { id: template.id },
        select: { ownerId: true, ownedById: true },
      }),
    ).toEqual({ ownerId: newOwner.id, ownedById: newOwner.id });
  });
});
