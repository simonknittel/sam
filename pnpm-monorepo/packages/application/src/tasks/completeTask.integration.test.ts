import { prisma, TaskRewardType, TaskVisibility } from "@sam-monorepo/database";
import { AccessItemKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { accessOwnerData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ConflictError, ForbiddenError, ValidationError } from "../errors.js";
import { completeTask } from "./completeTask.js";
import { deleteTaskCompletion } from "./deleteTaskCompletion.js";
import { updateTask, updateTaskInputSchema } from "./updateTask.js";

beforeEach(async () => {
  await truncateAllTables();
});

const NEW_SILC_CREATOR_PERMISSIONS = [
  "task;read",
  "task;create;taskRewardType=NEW_SILC",
];

const createNewSilcTask = async () => {
  const creator = await prisma.citizen.create({
    data: { handle: "auftraggeber" },
  });
  const assignee = await prisma.citizen.create({
    data: { handle: "arbeiter" },
  });
  const task = await prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.GROUP,
      rewardType: TaskRewardType.NEW_SILC,
      rewardSilcValue: 100,
      repeatable: 3,
      canSelfComplete: true,
      createdById: creator.id,
      ...accessOwnerData(AccessItemKind.Task, creator.id),
      assignments: {
        create: { citizenId: assignee.id, createdById: creator.id },
      },
    },
  });
  const creatorActor = createTestActor({
    userId: "creator",
    citizen: creator,
    permissionStrings: NEW_SILC_CREATOR_PERMISSIONS,
  });
  const assigneeActor = createTestActor({
    userId: "assignee",
    citizen: assignee,
    permissionStrings: ["task;read"],
  });

  return { creator, assignee, task, creatorActor, assigneeActor };
};

const findTaskState = (taskId: string) =>
  prisma.task.findUniqueOrThrow({
    where: { id: taskId },
    select: {
      completedAt: true,
      assignments: { select: { citizenId: true } },
      completions: {
        where: { deletedAt: null },
        select: { id: true, silcTransactions: { select: { value: true } } },
      },
    },
  });

test("a group task stays open until its last completion, keeps its assignees and links the rewards to each completion", async () => {
  const { assignee, task, assigneeActor } = await createNewSilcTask();
  const { context } = createTestApplicationContext();
  const input = { task_id: task.id, completionist_ids: [assignee.id] };

  const first = await completeTask(context, assigneeActor, {
    ...input,
    expected_completion_count: 0,
  });
  expect(first).toMatchObject({ status: "open", completion_count: 1 });
  expect(await findTaskState(task.id)).toEqual({
    completedAt: null,
    assignments: [{ citizenId: assignee.id }],
    completions: [
      { id: expect.any(String), silcTransactions: [{ value: 100 }] },
    ],
  });

  await completeTask(context, assigneeActor, input);
  const last = await completeTask(context, assigneeActor, input);
  expect(last).toMatchObject({ status: "completed", completion_count: 3 });
  expect(last.completions[0]!.completionists).toEqual([
    { id: assignee.id, handle: "arbeiter" },
  ]);

  await expect(completeTask(context, assigneeActor, input)).rejects.toThrow(
    ConflictError,
  );
  expect(
    await prisma.citizen.findUniqueOrThrow({
      where: { id: assignee.id },
      select: { silcBalance: true },
    }),
  ).toEqual({ silcBalance: 300 });
});

test("a public task frees the places of its completionists while it stays open", async () => {
  const creator = await prisma.citizen.create({
    data: { handle: "auftraggeber" },
  });
  const [first, second] = await Promise.all(
    ["erster", "zweiter"].map((handle) =>
      prisma.citizen.create({ data: { handle } }),
    ),
  );
  const task = await prisma.task.create({
    data: {
      title: "Erz abbauen",
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm",
      repeatable: 2,
      createdById: creator.id,
      ...accessOwnerData(AccessItemKind.Task, creator.id),
      assignments: {
        createMany: {
          data: [first!, second!].map(({ id }) => ({
            citizenId: id,
            createdById: id,
          })),
        },
      },
    },
  });
  const { context } = createTestApplicationContext();
  const actor = createTestActor({
    userId: "creator",
    citizen: creator,
    permissionStrings: ["task;read"],
  });

  await completeTask(context, actor, {
    task_id: task.id,
    completionist_ids: [first!.id],
  });
  expect((await findTaskState(task.id)).assignments).toEqual([
    { citizenId: second!.id },
  ]);

  // The last completion closes the task and keeps its assignees
  await completeTask(context, actor, {
    task_id: task.id,
    completionist_ids: [second!.id],
  });
  expect(await findTaskState(task.id)).toMatchObject({
    completedAt: expect.any(Date),
    assignments: [{ citizenId: second!.id }],
  });
});

test("a second click and parallel completions cannot add more completions than expected", async () => {
  const { assignee, task, assigneeActor } = await createNewSilcTask();
  const { context } = createTestApplicationContext();
  const input = {
    task_id: task.id,
    completionist_ids: [assignee.id],
    expected_completion_count: 0,
  };

  await completeTask(context, assigneeActor, input);
  await expect(completeTask(context, assigneeActor, input)).rejects.toThrow(
    ConflictError,
  );

  await prisma.task.update({
    where: { id: task.id },
    data: { repeatable: 2 },
  });
  const results = await Promise.allSettled(
    [1, 2].map(() =>
      completeTask(context, assigneeActor, {
        task_id: task.id,
        completionist_ids: [assignee.id],
      }),
    ),
  );
  expect(results.map(({ status }) => status).sort()).toEqual([
    "fulfilled",
    "rejected",
  ]);
  expect((await findTaskState(task.id)).completions).toHaveLength(2);
  expect(await prisma.silcTransaction.count()).toBe(2);
});

test("the total can go down to the number of completions, which closes the task", async () => {
  const { assignee, task, creatorActor } = await createNewSilcTask();
  const { context } = createTestApplicationContext();
  for (const expectedCount of [0, 1])
    await completeTask(context, creatorActor, {
      task_id: task.id,
      completionist_ids: [assignee.id],
      expected_completion_count: expectedCount,
    });

  await expect(
    updateTask(
      context,
      creatorActor,
      updateTaskInputSchema.parse({ task_id: task.id, repeatable: 1 }),
    ),
  ).rejects.toThrow(ValidationError);

  const output = await updateTask(
    context,
    creatorActor,
    updateTaskInputSchema.parse({ task_id: task.id, repeatable: 2 }),
  );
  expect(output).toMatchObject({
    status: "completed",
    repeatable: 2,
    completion_count: 2,
  });
});

test("the undo of a completion deletes its rewards and opens the completed task again", async () => {
  const { assignee, task, creatorActor, assigneeActor } =
    await createNewSilcTask();
  await prisma.task.update({
    where: { id: task.id },
    data: { repeatable: 1 },
  });
  const { context } = createTestApplicationContext();
  const completed = await completeTask(context, assigneeActor, {
    task_id: task.id,
    completionist_ids: [assignee.id],
  });
  const input = { task_completion_id: completed.completions[0]!.id };

  // An assignee who can complete the task cannot undo the completion
  await expect(
    deleteTaskCompletion(context, assigneeActor, input),
  ).rejects.toThrow(ForbiddenError);

  const output = await deleteTaskCompletion(context, creatorActor, input);
  expect(output).toMatchObject({
    status: "open",
    completion_count: 0,
    completions: [],
  });
  expect(
    await prisma.silcTransaction.findMany({
      select: { deletedAt: true, taskCompletionId: true },
    }),
  ).toEqual([
    {
      deletedAt: expect.any(Date),
      taskCompletionId: input.task_completion_id,
    },
  ]);
  expect(
    await prisma.citizen.findUniqueOrThrow({
      where: { id: assignee.id },
      select: { silcBalance: true },
    }),
  ).toEqual({ silcBalance: 0 });
});

test("only a creator of new SILC can change the total or undo a completion of a task with new SILC", async () => {
  const { assignee, task, assigneeActor } = await createNewSilcTask();
  const { context } = createTestApplicationContext();
  const manager = await prisma.citizen.create({
    data: { handle: "verwalter" },
  });
  const managerActor = createTestActor({
    userId: "manager",
    citizen: manager,
    permissionStrings: ["task;read", "task;manage"],
  });
  const input = updateTaskInputSchema.parse({
    task_id: task.id,
    repeatable: 1_000,
  });

  await expect(updateTask(context, managerActor, input)).rejects.toThrow(
    ForbiddenError,
  );
  const completed = await completeTask(context, assigneeActor, {
    task_id: task.id,
    completionist_ids: [assignee.id],
  });
  await expect(
    deleteTaskCompletion(context, managerActor, {
      task_completion_id: completed.completions[0]!.id,
    }),
  ).rejects.toThrow(ForbiddenError);
  expect(
    await prisma.task.findUniqueOrThrow({
      where: { id: task.id },
      select: { repeatable: true },
    }),
  ).toEqual({ repeatable: 3 });

  const output = await updateTask(
    context,
    createTestActor({
      userId: "manager",
      citizen: manager,
      permissionStrings: [
        "task;read",
        "task;manage",
        "task;create;taskRewardType=NEW_SILC",
      ],
    }),
    input,
  );
  expect(output).toMatchObject({ repeatable: 1_000, completion_count: 1 });
});

test("an assignee cannot credit a citizen who is not an assignee, nor complete a task without self-completion, and the ledger stays empty", async () => {
  const { assignee, task, assigneeActor } = await createNewSilcTask();
  const stranger = await prisma.citizen.create({
    data: { handle: "fremder" },
  });
  const { context } = createTestApplicationContext();

  await expect(
    completeTask(context, assigneeActor, {
      task_id: task.id,
      completionist_ids: [assignee.id, stranger.id],
    }),
  ).rejects.toThrow(ForbiddenError);

  await prisma.task.update({
    where: { id: task.id },
    data: { canSelfComplete: false },
  });
  await expect(
    completeTask(context, assigneeActor, {
      task_id: task.id,
      completionist_ids: [assignee.id],
    }),
  ).rejects.toThrow(ForbiddenError);

  expect(await prisma.silcTransaction.count()).toBe(0);
  expect(await findTaskState(task.id)).toMatchObject({
    completedAt: null,
    completions: [],
  });
});
