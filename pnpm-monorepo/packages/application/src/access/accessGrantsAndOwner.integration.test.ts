import { prisma } from "@sam-monorepo/database";
import {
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
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  accessOwnerData,
  createAccessGrants,
  findAccessGrants,
  findAccessOwnerId,
} from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import type { Actor } from "../actor.js";
import { ConflictError, ForbiddenError } from "../errors.js";
import { AccessErrorMessage } from "./accessErrors.js";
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

const createFutureEvent = ({
  ownerId,
  createdById = null,
}: {
  readonly ownerId: string | null;
  readonly createdById?: string | null;
}) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
      createdById,
      ...accessOwnerData(AccessItemKind.Event, ownerId),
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
      data: {
        name: "Vorlage",
        ...accessOwnerData(AccessItemKind.EventTemplate, owner.id),
      },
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
    await createAccessGrants(item, [citizenGrant, managerRoleGrant]);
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

    expect(await findAccessGrants(item)).toEqual(
      expect.arrayContaining([citizenGrant, managerRoleGrant, viewRoleGrant]),
    );
    expect(await findAccessGrants(item)).toHaveLength(3);
    /** A change of the grants keeps the owner grant */
    expect(await findAccessOwnerId(item)).toBe(owner.id);
    /** The old storage has no Manage: a manager role edits there */
    expect(
      await prisma.eventTemplateRoleAccess.findMany({
        where: { templateId: template.id },
        select: { roleId: true, type: true },
      }),
    ).toEqual(
      expect.arrayContaining([
        { roleId: managerRole.id, type: EventTemplateAccessType.EDIT },
        { roleId: viewRole.id, type: EventTemplateAccessType.READ },
      ]),
    );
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

  test("two parallel changes of the managers of an event both stay", async () => {
    const [owner, first, second] = await Promise.all([
      createCitizen("owner"),
      createCitizen("first"),
      createCitizen("second"),
    ]);
    const event = await createFutureEvent({ ownerId: owner.id });
    const item = { kind: AccessItemKind.Event, id: event.id } as const;
    const actor = actorOf(owner, ["event;read"]);
    const { context } = createTestApplicationContext();

    await Promise.all(
      [first, second].map((citizen) =>
        changeAccessGrants(context, actor, item, (current) =>
          addAccessManagers(current, {
            citizenIds: [citizen.id],
            roleIds: [],
          }),
        ),
      ),
    );

    expect(
      getAccessManagers(await findAccessGrants(item)).citizenIds.toSorted(),
    ).toEqual([first.id, second.id].toSorted());
  });
});

describe("transferAccessOwner", () => {
  test("of two parallel transfers, the second fails as a conflict", async () => {
    const [owner, first, second] = await Promise.all([
      createCitizen("owner"),
      createCitizen("first"),
      createCitizen("second"),
    ]);
    const event = await createFutureEvent({ ownerId: owner.id });
    const actor = actorOf(owner, ["event;read"]);
    const { context } = createTestApplicationContext();

    const results = await Promise.allSettled(
      [first, second].map((citizen) =>
        transferAccessOwner(context, actor, {
          item_kind: AccessItemKind.Event,
          item_id: event.id,
          new_owner_id: citizen.id,
        }),
      ),
    );

    expect(results.map(({ status }) => status).toSorted()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(results).toContainEqual({
      status: "rejected",
      reason: expect.any(ConflictError),
    });
  });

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
    await createAccessGrants({ kind: AccessItemKind.Event, id: event.id }, [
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

    expect(
      await findAccessOwnerId({ kind: AccessItemKind.Event, id: event.id }),
    ).toBe(newOwner.id);
    const stored = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      select: { managers: { select: { id: true } } },
    });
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

  test("a transfer removes the citizen grants of the new owner, also in the old storage, and keeps the other grants", async () => {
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
        ...accessOwnerData(AccessItemKind.Task, owner.id),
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
    const newOwnerViewGrant = {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: newOwner.id },
      level: AccessLevel.View,
    } as const;
    const everyoneGrant = {
      grantee: { kind: AccessGranteeKind.Everyone },
      level: AccessLevel.View,
    } as const;
    await createAccessGrants(eventItem, [
      managerGrant,
      newOwnerGrant,
      newOwnerViewGrant,
      everyoneGrant,
    ]);
    await createAccessGrants(taskItem, [managerGrant, newOwnerGrant]);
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

    expect(await findAccessGrants(eventItem)).toEqual(
      expect.arrayContaining([managerGrant, everyoneGrant]),
    );
    expect(await findAccessGrants(eventItem)).toHaveLength(2);
    expect(await findAccessGrants(taskItem)).toEqual([managerGrant]);
    expect(await findAccessOwnerId(eventItem)).toBe(newOwner.id);
    expect(await findAccessOwnerId(taskItem)).toBe(newOwner.id);
    const stored = await prisma.event.findUniqueOrThrow({
      where: { id: event.id },
      select: { managers: { select: { id: true } } },
    });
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

  test("a template transfer moves the owner grant and also writes the old owner column, and the new owner must not be deleted", async () => {
    const [owner, newOwner, deletedCitizen] = await Promise.all([
      createCitizen("owner"),
      createCitizen("new-owner"),
      createCitizen("deleted", TEST_NOW),
    ]);
    const template = await prisma.eventTemplate.create({
      data: {
        name: "Vorlage",
        ownedById: owner.id,
        ...accessOwnerData(AccessItemKind.EventTemplate, owner.id),
      },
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
      await findAccessOwnerId({
        kind: AccessItemKind.EventTemplate,
        id: template.id,
      }),
    ).toBe(newOwner.id);
    expect(
      await prisma.eventTemplate.findUniqueOrThrow({
        where: { id: template.id },
        select: { ownedById: true },
      }),
    ).toEqual({ ownedById: newOwner.id });
  });
});
