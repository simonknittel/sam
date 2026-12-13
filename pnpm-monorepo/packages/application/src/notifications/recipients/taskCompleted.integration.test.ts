import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  prisma,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database";
import { AccessItemKind } from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { accessOwnerData } from "../../../test/accessData.js";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findTaskCompletedRecipients } from "./taskCompleted.js";

const RECEIVER_PERMISSION_STRINGS = ["login;manage", "task;read"];

const createCompletedTask = (ownerId: string, confirmedById: string) =>
  prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.GROUP,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      repeatable: 3,
      ...accessOwnerData(AccessItemKind.Task, ownerId),
      completions: {
        create: [
          {
            createdAt: new Date(TEST_NOW.getTime() - 60_000),
            createdById: confirmedById,
          },
          { createdAt: TEST_NOW, createdById: confirmedById },
        ],
      },
    },
    include: { completions: { orderBy: { createdAt: "asc" } } },
  });

beforeEach(async () => {
  await truncateAllTables();
});

describe("findTaskCompletedRecipients", () => {
  test("notifies the owner of the task about the citizen who confirmed the completion, with the progress", async () => {
    const owner = await createCitizenWithPermissions(
      "owner",
      RECEIVER_PERMISSION_STRINGS,
    );
    const worker = await createCitizenWithPermissions(
      "worker",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createCompletedTask(owner.id, worker.id);
    const { context } = createTestApplicationContext();

    expect(
      await findTaskCompletedRecipients(context, {
        taskId: task.id,
        taskCompletionId: task.completions[0]!.id,
      }),
    ).toEqual({
      task: { id: task.id, title: task.title },
      citizenHandle: "worker",
      completionCount: 1,
      repeatable: 3,
      recipients: [{ citizenId: owner.id }],
    });
  });

  test("notifies the owner and the managers of the task, but not the holders of task;manage", async () => {
    const managerRole = await prisma.role.create({ data: { name: "Leitung" } });
    const [owner, roleManager, worker] = await Promise.all(
      ["owner", "role-manager", "worker"].map((handle) =>
        createCitizenWithPermissions(
          handle,
          RECEIVER_PERMISSION_STRINGS,
          handle === "role-manager" ? [managerRole.id] : [],
        ),
      ),
    );
    await createCitizenWithPermissions("task-manager", [
      ...RECEIVER_PERMISSION_STRINGS,
      "task;manage",
    ]);
    const task = await createCompletedTask(owner!.id, worker!.id);
    await prisma.accessGrant.create({
      data: {
        taskId: task.id,
        granteeKind: AccessGrantGranteeKind.role,
        granteeRoleId: managerRole.id,
        level: AccessGrantLevel.manage,
      },
    });
    const { context } = createTestApplicationContext();

    const result = await findTaskCompletedRecipients(context, {
      taskId: task.id,
    });

    expect(
      result?.recipients.map((recipient) => recipient.citizenId).toSorted(),
    ).toEqual([owner!.id, roleManager!.id].toSorted());
  });

  test("notifies nobody when the owner completed the own task", async () => {
    const owner = await createCitizenWithPermissions(
      "owner",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createCompletedTask(owner.id, owner.id);
    const { context } = createTestApplicationContext();

    expect(
      await findTaskCompletedRecipients(context, { taskId: task.id }),
    ).toMatchObject({ recipients: [] });
  });
});
