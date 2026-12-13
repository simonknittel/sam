import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  prisma,
  TaskRewardType,
  TaskVisibility,
  type Prisma,
} from "@sam-monorepo/database";
import { AccessItemKind } from "@sam-monorepo/domain";
import { beforeAll, describe, expect, test } from "vitest";
import { findAccessOwnerId } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { toAccessOwnerGrantData } from "../access/accessOwner.js";
import type { Actor } from "../actor.js";
import { createTask, createTaskInputSchema } from "./createTask.js";
import { isAllowedToManageTask, TASK_ACCESS_SELECT } from "./taskRules.js";
import {
  buildManagedTasksWhere,
  buildOwnManagedTasksWhere,
  getVisibleTasksWhere,
} from "./taskWhere.js";

/**
 * The manage check of one task and the filters of the lists come from the
 * same definition (`TASK_ACCESS`), thus they must agree on each fixture. The
 * tasks are group tasks without assignees: only the owner, the managers and
 * `task;manage` see them, thus the visible-tasks filter shows the managers.
 */

interface Fixtures {
  readonly actors: Record<
    "owner" | "citizenManager" | "roleManager" | "stranger" | "override",
    Actor
  >;
  readonly taskIds: Record<
    | "owned"
    | "citizenGrant"
    | "roleGrant"
    | "deleted"
    | "withoutOwner"
    | "viewGrant",
    string
  >;
}

let fixtures: Fixtures;

const createGroupTask = (
  title: string,
  ownerId: string | null,
  grants: readonly Prisma.AccessGrantUncheckedCreateWithoutTaskInput[] = [],
  data: Partial<Prisma.TaskUncheckedCreateInput> = {},
) =>
  prisma.task.create({
    data: {
      title,
      visibility: TaskVisibility.GROUP,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm",
      ...data,
      accessGrants: {
        create: [
          ...(ownerId === null
            ? []
            : [toAccessOwnerGrantData(AccessItemKind.Task, ownerId, null)]),
          ...grants,
        ],
      },
    },
    select: { id: true },
  });

const citizenGrant = (citizenId: string, level: AccessGrantLevel) => ({
  granteeKind: AccessGrantGranteeKind.citizen,
  granteeCitizenId: citizenId,
  level,
});

beforeAll(async () => {
  await truncateAllTables();

  const [owner, citizenManager, roleManager, stranger, override] =
    await Promise.all(
      ["owner", "citizen-manager", "role-manager", "stranger", "override"].map(
        (handle) => prisma.citizen.create({ data: { handle } }),
      ),
    );
  const managerRole = await prisma.role.create({ data: { name: "Logistik" } });

  const [owned, citizenGrantTask, roleGrantTask, deleted, withoutOwner, view] =
    await Promise.all([
      createGroupTask("owned", owner!.id),
      createGroupTask("citizen grant", owner!.id, [
        citizenGrant(citizenManager!.id, AccessGrantLevel.manage),
      ]),
      createGroupTask("role grant", owner!.id, [
        {
          granteeKind: AccessGrantGranteeKind.role,
          granteeRoleId: managerRole.id,
          level: AccessGrantLevel.manage,
        },
      ]),
      createGroupTask(
        "deleted",
        owner!.id,
        [citizenGrant(citizenManager!.id, AccessGrantLevel.manage)],
        { deletedAt: new Date("2026-06-01T10:00:00.000Z") },
      ),
      /** The creator has no rights */
      createGroupTask("without owner", null, [], {
        createdById: stranger!.id,
      }),
      /** Tasks have only Manage grants: a View grant names nobody */
      createGroupTask("view grant", null, [
        citizenGrant(stranger!.id, AccessGrantLevel.view),
      ]),
    ]);

  const permissionStrings = ["task;read"];
  fixtures = {
    actors: {
      owner: createTestActor({
        userId: "owner",
        citizen: owner!,
        permissionStrings,
      }),
      citizenManager: createTestActor({
        userId: "citizen-manager",
        citizen: citizenManager!,
        permissionStrings,
      }),
      roleManager: createTestActor({
        userId: "role-manager",
        citizen: roleManager!,
        roleIds: [managerRole.id],
        permissionStrings,
      }),
      stranger: createTestActor({
        userId: "stranger",
        citizen: stranger!,
        permissionStrings,
      }),
      override: createTestActor({
        userId: "override",
        citizen: override!,
        permissionStrings: [...permissionStrings, "task;manage"],
      }),
    },
    taskIds: {
      owned: owned.id,
      citizenGrant: citizenGrantTask.id,
      roleGrant: roleGrantTask.id,
      deleted: deleted.id,
      withoutOwner: withoutOwner.id,
      viewGrant: view.id,
    },
  };
});

const sortIds = (ids: Iterable<string>) => [...ids].toSorted();

const findCheckedTaskIds = async (actor: Actor) => {
  const tasks = await prisma.task.findMany({
    select: { id: true, ...TASK_ACCESS_SELECT },
  });

  return sortIds(
    tasks
      .filter((task) => isAllowedToManageTask(actor, task))
      .map((task) => task.id),
  );
};

const findTaskIds = async (where: Prisma.TaskWhereInput) =>
  sortIds(
    (await prisma.task.findMany({ where, select: { id: true } })).map(
      (task) => task.id,
    ),
  );

describe("the manage check and the filters agree", () => {
  test.each([
    ["owner", ["owned", "citizenGrant", "roleGrant"]],
    ["citizenManager", ["citizenGrant"]],
    ["roleManager", ["roleGrant"]],
    ["stranger", []],
    [
      "override",
      ["owned", "citizenGrant", "roleGrant", "withoutOwner", "viewGrant"],
    ],
  ] as const)("for the %s", async (actorKey, expectedTaskKeys) => {
    const actor = fixtures.actors[actorKey];
    const expectedIds = sortIds(
      expectedTaskKeys.map((taskKey) => fixtures.taskIds[taskKey]),
    );

    expect(await findCheckedTaskIds(actor)).toEqual(expectedIds);
    expect(await findTaskIds(buildManagedTasksWhere(actor))).toEqual(
      expectedIds,
    );
    expect(
      await findTaskIds({
        AND: [{ deletedAt: null }, getVisibleTasksWhere(actor)],
      }),
    ).toEqual(expectedIds);
  });

  /** The list filter of the own tasks ignores `task;manage` */
  test.each([
    ["owner", ["owned", "citizenGrant", "roleGrant", "deleted"]],
    ["citizenManager", ["citizenGrant", "deleted"]],
    ["roleManager", ["roleGrant"]],
    ["override", []],
  ] as const)(
    "the own managed tasks of the %s",
    async (actorKey, expectedTaskKeys) => {
      expect(
        await findTaskIds(buildOwnManagedTasksWhere(fixtures.actors[actorKey])),
      ).toEqual(
        sortIds(expectedTaskKeys.map((taskKey) => fixtures.taskIds[taskKey])),
      );
    },
  );
});

test("the creator of a new task becomes its owner and manages it", async () => {
  const creator = await prisma.citizen.create({ data: { handle: "creator" } });
  const actor = createTestActor({
    userId: "creator",
    citizen: creator,
    permissionStrings: ["task;read", "task;create"],
  });
  const { context } = createTestApplicationContext();

  const output = await createTask(
    context,
    actor,
    createTaskInputSchema.parse({
      title: "Frachter eskortieren",
      visibility: "public",
      reward: { type: "text", value: "Ruhm" },
    }),
  );

  expect(output.task.can_manage).toBe(true);
  expect(
    await findAccessOwnerId({ kind: AccessItemKind.Task, id: output.task.id }),
  ).toBe(creator.id);
  expect(
    await prisma.task.findUniqueOrThrow({
      where: { id: output.task.id },
      select: { createdById: true },
    }),
  ).toEqual({ createdById: creator.id });
});

test("a new task gets its managers, without the creator", async () => {
  const [creator, manager] = await Promise.all(
    ["manager-creator", "co-manager"].map((handle) =>
      prisma.citizen.create({ data: { handle } }),
    ),
  );
  const role = await prisma.role.create({ data: { name: "Eskorte" } });
  const actor = createTestActor({
    userId: "manager-creator",
    citizen: creator!,
    permissionStrings: ["task;read", "task;create", "otherRole;read;roleId=*"],
  });
  const { context } = createTestApplicationContext();

  const output = await createTask(
    context,
    actor,
    createTaskInputSchema.parse({
      title: "Hangar räumen",
      visibility: "public",
      reward: { type: "text", value: "Ruhm" },
      manager_role_ids: [role.id],
      manager_citizen_ids: [manager!.id, creator!.id],
    }),
  );

  expect(
    await prisma.accessGrant.findMany({
      where: {
        taskId: output.task.id,
        level: { not: AccessGrantLevel.owner },
      },
      select: {
        granteeKind: true,
        granteeCitizenId: true,
        granteeRoleId: true,
        level: true,
      },
      orderBy: { granteeKind: "asc" },
    }),
  ).toEqual([
    {
      granteeKind: AccessGrantGranteeKind.citizen,
      granteeCitizenId: manager!.id,
      granteeRoleId: null,
      level: AccessGrantLevel.manage,
    },
    {
      granteeKind: AccessGrantGranteeKind.role,
      granteeCitizenId: null,
      granteeRoleId: role.id,
      level: AccessGrantLevel.manage,
    },
  ]);
});
