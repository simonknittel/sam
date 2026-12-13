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
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findTaskAcceptedRecipients } from "./taskAccepted.js";

const RECEIVER_PERMISSION_STRINGS = ["login;manage", "task;read"];

const createPublicTask = (ownerId: string, assigneeIds: readonly string[]) =>
  prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      ...accessOwnerData(AccessItemKind.Task, ownerId),
      assignments: {
        create: assigneeIds.map((citizenId) => ({ citizenId })),
      },
    },
  });

beforeEach(async () => {
  await truncateAllTables();
});

describe("findTaskAcceptedRecipients", () => {
  test("notifies the owner of the task about the citizen who accepted it", async () => {
    const owner = await createCitizenWithPermissions(
      "owner",
      RECEIVER_PERMISSION_STRINGS,
    );
    const worker = await createCitizenWithPermissions(
      "worker",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createPublicTask(owner.id, [worker.id]);
    const { context } = createTestApplicationContext();

    expect(
      await findTaskAcceptedRecipients(context, {
        taskId: task.id,
        citizenId: worker.id,
      }),
    ).toEqual({
      task: { id: task.id, title: task.title },
      citizenHandle: "worker",
      recipients: [{ citizenId: owner.id }],
    });
  });

  test("notifies the owner and the managers, but not the holders of task;manage and not the citizen who accepted it", async () => {
    const managerRole = await prisma.role.create({ data: { name: "Leitung" } });
    const [owner, citizenManager, roleManager, managingWorker] =
      await Promise.all(
        ["owner", "citizen-manager", "role-manager", "managing-worker"].map(
          (handle) =>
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
    const task = await createPublicTask(owner!.id, [managingWorker!.id]);
    await prisma.accessGrant.createMany({
      data: [
        {
          taskId: task.id,
          granteeKind: AccessGrantGranteeKind.citizen,
          granteeCitizenId: citizenManager!.id,
          level: AccessGrantLevel.manage,
        },
        {
          taskId: task.id,
          granteeKind: AccessGrantGranteeKind.citizen,
          granteeCitizenId: managingWorker!.id,
          level: AccessGrantLevel.manage,
        },
        {
          taskId: task.id,
          granteeKind: AccessGrantGranteeKind.role,
          granteeRoleId: managerRole.id,
          level: AccessGrantLevel.manage,
        },
      ],
    });
    const { context } = createTestApplicationContext();

    const result = await findTaskAcceptedRecipients(context, {
      taskId: task.id,
      citizenId: managingWorker!.id,
    });

    expect(
      result?.recipients.map((recipient) => recipient.citizenId).toSorted(),
    ).toEqual([owner!.id, citizenManager!.id, roleManager!.id].toSorted());
  });

  test("notifies nobody when the owner accepted the own task", async () => {
    const owner = await createCitizenWithPermissions(
      "owner",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createPublicTask(owner.id, [owner.id]);
    const { context } = createTestApplicationContext();

    expect(
      await findTaskAcceptedRecipients(context, {
        taskId: task.id,
        citizenId: owner.id,
      }),
    ).toMatchObject({ recipients: [] });
  });

  test("notifies nobody when the citizen dropped the task before the delivery", async () => {
    const owner = await createCitizenWithPermissions(
      "owner",
      RECEIVER_PERMISSION_STRINGS,
    );
    const worker = await createCitizenWithPermissions(
      "worker",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createPublicTask(owner.id, []);
    const { context } = createTestApplicationContext();

    expect(
      await findTaskAcceptedRecipients(context, {
        taskId: task.id,
        citizenId: worker.id,
      }),
    ).toBeNull();
  });
});
