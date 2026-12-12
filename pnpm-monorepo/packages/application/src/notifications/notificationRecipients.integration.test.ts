import { prisma, TaskRewardType, TaskVisibility } from "@sam-monorepo/database";
import { NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { findNotificationDrafts } from "./notificationRecipients.js";

const RECEIVER_PERMISSION_STRINGS = ["login;manage", "task;read"];

beforeEach(async () => {
  await truncateAllTables();
});

test("one trigger of new tasks notifies the readers of a public task and the assignees of a personalized task", async () => {
  const reader = await createCitizenWithPermissions(
    "reader",
    RECEIVER_PERMISSION_STRINGS,
  );
  const assignee = await createCitizenWithPermissions(
    "assignee",
    RECEIVER_PERMISSION_STRINGS,
  );
  const [publicTask, personalizedTask] = await Promise.all([
    prisma.task.create({
      data: {
        title: "Frachter eskortieren",
        visibility: TaskVisibility.PUBLIC,
        rewardType: TaskRewardType.TEXT,
        rewardTypeTextValue: "Ruhm und Ehre",
        // Only the public task notifies the reader, thus the assignee
        // created it
        createdById: assignee.id,
      },
    }),
    prisma.task.create({
      data: {
        title: "Lager aufräumen",
        visibility: TaskVisibility.PERSONALIZED,
        rewardType: TaskRewardType.TEXT,
        rewardTypeTextValue: "Dank",
        assignments: { create: [{ citizenId: assignee.id }] },
      },
    }),
  ]);
  const { context } = createTestApplicationContext();

  const drafts = await findNotificationDrafts(
    context,
    NotificationKind.TaskCreated,
    { taskIds: [publicTask.id, personalizedTask.id] },
  );

  expect(drafts).toEqual(
    expect.arrayContaining([
      {
        receiverId: reader.id,
        notificationType: NotificationKind.TaskCreated,
        payload: { taskId: publicTask.id, taskTitle: publicTask.title },
      },
      {
        receiverId: assignee.id,
        notificationType: NotificationKind.TaskAssignmentUpdated,
        payload: {
          taskId: personalizedTask.id,
          taskTitle: personalizedTask.title,
        },
      },
    ]),
  );
  expect(drafts).toHaveLength(2);
});
