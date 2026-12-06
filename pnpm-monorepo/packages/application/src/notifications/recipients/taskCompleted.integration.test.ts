import { prisma, TaskRewardType, TaskVisibility } from "@sam-monorepo/database";
import { beforeEach, describe, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../../test/database.js";
import { findTaskCompletedRecipients } from "./taskCompleted.js";

const RECEIVER_PERMISSION_STRINGS = ["login;manage", "task;read"];

const createCompletedTask = (createdById: string, confirmedById: string) =>
  prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.GROUP,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      repeatable: 3,
      createdById,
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
  test("notifies the creator of the task about the citizen who confirmed the completion, with the progress", async () => {
    const creator = await createCitizenWithPermissions(
      "creator",
      RECEIVER_PERMISSION_STRINGS,
    );
    const worker = await createCitizenWithPermissions(
      "worker",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createCompletedTask(creator.id, worker.id);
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
      recipients: [{ citizenId: creator.id }],
    });
  });

  test("notifies nobody when the creator completed the own task", async () => {
    const creator = await createCitizenWithPermissions(
      "creator",
      RECEIVER_PERMISSION_STRINGS,
    );
    const task = await createCompletedTask(creator.id, creator.id);
    const { context } = createTestApplicationContext();

    expect(
      await findTaskCompletedRecipients(context, { taskId: task.id }),
    ).toMatchObject({ recipients: [] });
  });
});
