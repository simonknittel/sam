import type { Locator, Page } from "@playwright/test";
import type { Prisma, PrismaClient } from "@sam-monorepo/database/client";
import {
  AccessGrantLevel,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database/client";
import { expectAuditEvents } from "../fixtures/audit";
import { startParallelChange } from "../fixtures/database";
import {
  assignRole,
  createCitizen,
  createRole,
  managerGrantRows,
  ownerGrantRows,
  type TestCitizen,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  FORBIDDEN_TEXT,
  inlineEditorTrigger,
  modal,
  NOT_FOUND_TEXT,
  pickFromSearch,
  pickRoles,
  SAVED_TEXT,
  saveInlineEditor,
  sectionByHeading,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const editButtons = (scope: Locator | Page) => inlineEditorTrigger(scope);

const CLOSED_TASK_TEXT = "Der Task ist bereits abgeschlossen.";

const completeButton = (page: Page) =>
  page.getByRole("button", { name: "Erfüllung bestätigen" });

const completionsHeading = (page: Page, progress: string) =>
  page.getByRole("heading", { name: `Erfüllungen · ${progress}` });

/** A completion like the one of `completeTask`, without the reward */
const completeInDatabase = (
  prisma: PrismaClient | Prisma.TransactionClient,
  taskId: string,
  citizenId: string,
  { closesTask }: { readonly closesTask: boolean },
) =>
  prisma.task.update({
    where: { id: taskId },
    data: {
      ...(closesTask && { completedAt: new Date() }),
      completions: {
        create: {
          createdById: citizenId,
          completionists: { create: { citizenId } },
        },
      },
    },
  });

const createNewSilcTask = (
  prisma: PrismaClient,
  creator: TestCitizen,
  worker: TestCitizen,
  title: string,
  data: Partial<Prisma.TaskUncheckedCreateInput> = {},
) =>
  prisma.task.create({
    data: {
      title,
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.NEW_SILC,
      rewardSilcValue: 50,
      createdById: creator.entity.id,
      accessGrants: { create: ownerGrantRows(creator.entity.id) },
      assignments: {
        create: {
          citizenId: worker.entity.id,
          createdById: creator.entity.id,
        },
      },
      ...data,
    },
  });

test("a task can be created and three of its fields edited inline", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "task;create", "otherRole;read;roleId=*"],
  });
  const managerRole = await createRole(prisma, { name: "Konvoileitung" });

  await signIn(manager.user);
  await page.goto("/app/tasks");

  const createModal = modal(page, "Neuer Task");
  await clickUntilVisible(
    page.getByRole("button", { name: "Neuer Task" }),
    createModal,
  );

  await createModal.getByLabel("Titel").fill("Erztransport eskortieren");
  await createModal.getByRole("button", { name: "Weiter" }).click();
  await createModal.getByRole("button", { name: "Weiter" }).click();
  await createModal.getByLabel("Text", { exact: true }).fill("Ruhm und Ehre");
  await createModal.getByRole("button", { name: "Weiter" }).click();
  await pickRoles(
    createModal
      .getByRole("group", { name: "Manager" })
      .getByRole("button", { name: "Rolle auswählen", exact: true }),
    [managerRole.name],
  );
  await createModal.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(createModal).not.toBeVisible();
  await expect(
    page.getByRole("link", { name: /Erztransport eskortieren/ }),
  ).toBeVisible();

  await page.getByRole("link", { name: /Erztransport eskortieren/ }).click();
  await expect(sectionByHeading(page, "Manager")).toContainText(
    managerRole.name,
  );
  const titleInput = page.locator('input[name="title"]');
  await clickUntilVisible(editButtons(page).first(), titleInput);
  await titleInput.fill("Titan-Erz eskortieren");
  await saveInlineEditor(page);
  await expect(editButtons(page).first()).toContainText(
    "Titan-Erz eskortieren",
  );

  const descriptionSection = sectionByHeading(page, "Briefing");
  const descriptionInput = descriptionSection.locator(
    'textarea[name="description"]',
  );
  await clickUntilVisible(
    descriptionSection.getByRole("button", { name: "Bearbeiten" }),
    descriptionInput,
  );
  await descriptionInput.fill("Begleitschutz von Lorville nach Everus Harbor.");
  await descriptionSection.getByRole("button", { name: "Speichern" }).click();
  await expect(descriptionSection).toContainText(
    "Begleitschutz von Lorville nach Everus Harbor.",
  );
  await expect(descriptionInput).not.toBeVisible();

  const rewardSection = sectionByHeading(page, "Belohnung");
  const rewardInput = rewardSection.locator(
    'textarea[name="rewardTypeTextValue"]',
  );
  await clickUntilVisible(editButtons(rewardSection), rewardInput);
  await rewardInput.fill("Ruhm, Ehre und eine Kiste Titan");
  await saveInlineEditor(page);
  await expect(rewardSection).toContainText("Ruhm, Ehre und eine Kiste Titan");
  await expect(rewardInput).not.toBeVisible();

  const task = await prisma.task.findFirst();
  expect(task).toMatchObject({
    title: "Titan-Erz eskortieren",
    description: "Begleitschutz von Lorville nach Everus Harbor.",
    rewardTypeTextValue: "Ruhm, Ehre und eine Kiste Titan",
  });
  await expectAuditEvents(prisma, [
    "TASK_TITLE_UPDATED",
    "TASK_DESCRIPTION_UPDATED",
    "TASK_REWARD_TEXT_UPDATED",
  ]);
});

test.describe("in a browser outside the time zone of the organization", () => {
  test.use({ timezoneId: "America/Los_Angeles" });

  test("the expiry time of a task keeps the entered wall time, also through inline edits", async ({
    page,
    prisma,
    signIn,
  }) => {
    const manager = await createCitizen(prisma, {
      handle: "task-verwalter",
      permissionStrings: ["task;read", "task;create"],
    });

    await signIn(manager.user);
    await page.goto("/app/tasks");

    const createModal = modal(page, "Neuer Task");
    await clickUntilVisible(
      page.getByRole("button", { name: "Neuer Task" }),
      createModal,
    );
    await createModal.getByLabel("Titel").fill("Frist einhalten");
    await createModal.getByRole("button", { name: "Weiter" }).click();
    await createModal.getByRole("button", { name: "Weiter" }).click();
    await createModal.getByLabel("Text", { exact: true }).fill("Ruhm und Ehre");
    await createModal.getByRole("button", { name: "Weiter" }).click();
    /**
     * Winter time: Berlin is one hour ahead of UTC. The year is far in the
     * future, thus the task does not expire and stays open and editable.
     */
    await createModal.getByLabel("Ablaufdatum").fill("2099-01-15T20:30");
    await createModal.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText(SAVED_TEXT)).toBeVisible();

    const readStoredExpiresAt = async () => {
      const task = await prisma.task.findFirstOrThrow({
        select: { expiresAt: true },
      });
      return task.expiresAt?.toISOString();
    };
    expect(await readStoredExpiresAt()).toBe("2099-01-15T19:30:00.000Z");

    await page.getByRole("link", { name: /Frist einhalten/ }).click();
    const expiresAtInput = page.locator('input[name="expiresAt"]');
    const expiresAtEditButton = (shownValue: string) =>
      editButtons(page).filter({ hasText: shownValue });

    await clickUntilVisible(
      expiresAtEditButton("15.01.2099, 20:30"),
      expiresAtInput,
    );
    await expect(expiresAtInput).toHaveValue("2099-01-15T20:30");
    await saveInlineEditor(page);
    await expect(expiresAtInput).not.toBeVisible();
    await expect(expiresAtEditButton("15.01.2099, 20:30")).toBeVisible();
    expect(await readStoredExpiresAt()).toBe("2099-01-15T19:30:00.000Z");

    await clickUntilVisible(
      expiresAtEditButton("15.01.2099, 20:30"),
      expiresAtInput,
    );
    await expiresAtInput.fill("2099-07-15T08:15");
    await saveInlineEditor(page);
    await expect(expiresAtInput).not.toBeVisible();
    await expect(expiresAtEditButton("15.07.2099, 08:15")).toBeVisible();
    expect(await readStoredExpiresAt()).toBe("2099-07-15T06:15:00.000Z");

    await page.reload();
    await clickUntilVisible(
      expiresAtEditButton("15.07.2099, 08:15"),
      expiresAtInput,
    );
    await expect(expiresAtInput).toHaveValue("2099-07-15T08:15");
  });
});

test("a citizen without management permission cannot edit a task", async ({
  page,
  prisma,
  signIn,
}) => {
  const creator = await createCitizen(prisma, { handle: "task-ersteller" });
  const bystander = await createCitizen(prisma, {
    handle: "task-beobachter",
    permissionStrings: ["task;read"],
  });
  const task = await createNewSilcTask(
    prisma,
    creator,
    bystander,
    "Fracht ausliefern",
  );

  await signIn(bystander.user);
  await page.goto(`/app/tasks/${task.id}`);

  await expect(
    page.getByText("Fracht ausliefern", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Aufgeben" })).toBeVisible();
  await expect(editButtons(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Bearbeiten" })).toHaveCount(0);
  await expect(completeButton(page)).toHaveCount(0);
});

const ownerTile = (page: Page) => sectionByHeading(page, "Besitzer");

const transferButton = (page: Page) =>
  ownerTile(page).getByRole("button", { name: "Übertragen" });

test("a citizen manager changes a task but cannot transfer it, and only the owner hands it over, which ends the Manage grant of the new owner", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "task-besitzerin",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const manager = await createCitizen(prisma, {
    handle: "task-managerin",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const task = await createTextTask(prisma, owner, "Konvoi sichern", {}, [
    manager.entity.id,
  ]);

  await signIn(manager.user);
  await page.goto(`/app/tasks/${task.id}`);
  await expect(
    ownerTile(page).getByRole("link", { name: "task-besitzerin" }),
  ).toBeVisible();
  await expect(
    sectionByHeading(page, "Manager").getByRole("link", {
      name: "task-managerin",
    }),
  ).toBeVisible();
  await expect(transferButton(page)).toHaveCount(0);

  const titleInput = page.locator('input[name="title"]');
  await clickUntilVisible(editButtons(page).first(), titleInput);
  await titleInput.fill("Konvoi nach Area18 sichern");
  await saveInlineEditor(page);
  await expect(editButtons(page).first()).toContainText(
    "Konvoi nach Area18 sichern",
  );
  await expect
    .poll(() => prisma.task.findUniqueOrThrow({ where: { id: task.id } }))
    .toMatchObject({ title: "Konvoi nach Area18 sichern" });

  await switchUser(owner.user);
  await page.goto(`/app/tasks/${task.id}`);
  const transferDialog = modal(page, "Besitz übertragen");
  await clickUntilVisible(transferButton(page), transferDialog);
  await pickFromSearch(
    page,
    transferDialog.getByRole("combobox", { name: "Citizen" }),
    "task-managerin",
  );
  await transferDialog.getByRole("button", { name: "Übertragen" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() =>
      prisma.accessGrant.findFirst({
        where: { taskId: task.id, level: AccessGrantLevel.owner },
        select: { granteeCitizenId: true },
      }),
    )
    .toEqual({ granteeCitizenId: manager.entity.id });

  /** Without a Manage grant or `task;manage`, the previous owner only reads */
  await expect(transferButton(page)).toHaveCount(0);
  await expect(editButtons(page)).toHaveCount(0);
  /** The new owner manages already, thus the transfer removed the grant */
  await expect(
    sectionByHeading(page, "Manager").getByRole("link", {
      name: "task-managerin",
    }),
  ).toHaveCount(0);
  expect(
    await prisma.accessGrant.count({
      where: { taskId: task.id, level: { not: AccessGrantLevel.owner } },
    }),
  ).toBe(0);
  await expectAuditEvents(prisma, [
    "TASK_TITLE_UPDATED",
    "ACCESS_OWNER_TRANSFERRED",
    "ACCESS_GRANTS_REPLACED",
  ]);
});

/** A PNG of one pixel, thus the tests do not load the Discord CDN */
const PIXEL_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

test("the participants show the Discord avatars, also for a viewer without citizen;read", async ({
  page,
  prisma,
  signIn,
}) => {
  const creator = await createCitizen(prisma, { handle: "avatar-ersteller" });
  const participant = await createCitizen(prisma, {
    handle: "avatar-teilnehmer",
    permissionStrings: ["task;read"],
  });
  const wingman = await createCitizen(prisma, {
    handle: "avatar-fluegelmann",
    permissionStrings: ["task;read"],
  });
  const withoutAvatar = await createCitizen(prisma, {
    handle: "avatar-ohne-bild",
    permissionStrings: ["task;read"],
  });
  const avatarUrl = (citizen: TestCitizen) =>
    `https://cdn.discordapp.com/avatars/${citizen.user.id}/avatar.png`;
  for (const citizen of [participant, wingman]) {
    await prisma.user.update({
      where: { id: citizen.user.id },
      data: { image: avatarUrl(citizen) },
    });
  }
  const task = await createNewSilcTask(
    prisma,
    creator,
    participant,
    "Avatare zeigen",
    {
      assignments: {
        create: [participant, wingman, withoutAvatar].map((citizen) => ({
          citizenId: citizen.entity.id,
          createdById: creator.entity.id,
        })),
      },
    },
  );
  await page.route("https://cdn.discordapp.com/**", (route) =>
    route.fulfill({ contentType: "image/png", body: PIXEL_PNG }),
  );
  const citizenLink = (handle: string) =>
    sectionByHeading(page, "Teilnehmer").getByRole("link", {
      name: handle,
      exact: true,
    });

  await signIn(participant.user);
  await page.goto(`/app/tasks/${task.id}`);
  await expect(page.getByText("Avatare zeigen", { exact: true })).toBeVisible();
  /** Twice the size of the largest link avatar, for a pixel ratio of 2 */
  await expect(citizenLink("avatar-teilnehmer").locator("img")).toHaveAttribute(
    "src",
    `${avatarUrl(participant)}?size=64`,
  );
  await expect(
    citizenLink("avatar-fluegelmann").locator("img"),
  ).toHaveAttribute("src", `${avatarUrl(wingman)}?size=64`);

  await expect(citizenLink("avatar-ohne-bild")).toBeVisible();
  await expect(citizenLink("avatar-ohne-bild").locator("img")).toHaveCount(0);
});

test("completing a task with a new SILC reward pays the completionists", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const worker = await createCitizen(prisma, { handle: "silc-arbeiter" });
  const task = await createNewSilcTask(
    prisma,
    manager,
    worker,
    "Station verteidigen",
  );

  await signIn(manager.user);
  await page.goto(`/app/tasks/${task.id}`);

  const completeModal = modal(page, "Erfüllung bestätigen");
  await clickUntilVisible(completeButton(page), completeModal);
  await expect(completeModal.getByText("silc-arbeiter")).toBeVisible();
  await completeModal.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText("Erfüllung bestätigt")).toBeVisible();
  await expect(page.getByText("Erfüllt", { exact: true })).toBeVisible();
  await expect(completionsHeading(page, "1 / 1")).toBeVisible();

  const completedTask = await prisma.task.findUnique({
    where: { id: task.id },
  });
  expect(completedTask?.completedAt).not.toBeNull();

  const workerEntity = await prisma.citizen.findUnique({
    where: { id: worker.entity.id },
  });
  expect(workerEntity?.silcBalance).toBe(50);
  expect(workerEntity?.totalEarnedSilc).toBe(50);
  const managerEntity = await prisma.citizen.findUnique({
    where: { id: manager.entity.id },
  });
  expect(managerEntity?.silcBalance).toBe(0);

  const reward = await prisma.silcTransaction.findFirst({
    where: { receiverId: worker.entity.id },
  });
  expect(reward).toMatchObject({
    value: 50,
    description: "Task erfüllt: Station verteidigen",
  });

  await expectAuditEvents(prisma, ["TASK_COMPLETED_V2"]);
});

test("a repeatable task stays open after a completion, lists it, and its creator can undo it", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const worker = await createCitizen(prisma, { handle: "erz-arbeiter" });
  const task = await prisma.task.create({
    data: {
      title: "Erz abbauen",
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm",
      repeatable: 2,
      createdById: manager.entity.id,
      accessGrants: { create: ownerGrantRows(manager.entity.id) },
      assignments: {
        create: {
          citizenId: worker.entity.id,
          createdById: worker.entity.id,
        },
      },
    },
  });

  await signIn(manager.user);
  await page.goto(`/app/tasks/${task.id}`);
  const completeModal = modal(page, "Erfüllung bestätigen");
  await clickUntilVisible(completeButton(page), completeModal);
  await expect(completeModal.getByText("erz-arbeiter")).toBeVisible();
  await completeModal.getByRole("button", { name: "Speichern" }).click();

  // The task stays open, and the place of the worker is free again
  const completions = sectionByHeading(page, "Erfüllungen · 1 / 2");
  await expect(completions.getByText("erz-arbeiter")).toBeVisible();
  await expect(completions.getByText("bestätigt von")).toBeVisible();
  await expect(
    page.getByText("Noch niemand hat diesen Task angenommen."),
  ).toBeVisible();
  await expect(completeButton(page)).toBeVisible();
  expect(await prisma.task.count()).toBe(1);

  const undoDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    completions.getByRole("button", { name: "Erfüllung zurücknehmen" }),
    undoDialog,
  );
  await undoDialog.getByRole("button", { name: "Zurücknehmen" }).click();

  await expect(page.getByText("Erfüllung zurückgenommen")).toBeVisible();
  await expect(completionsHeading(page, "1 / 2")).toHaveCount(0);
  expect(
    await prisma.taskCompletion.findFirstOrThrow({
      select: { deletedAt: true },
    }),
  ).toEqual({ deletedAt: expect.any(Date) });
  await expectAuditEvents(prisma, [
    "TASK_COMPLETED_V2",
    "TASK_COMPLETION_DELETED",
  ]);
});

test("a completion that waits for a parallel completion records nothing twice", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const worker = await createCitizen(prisma, { handle: "silc-arbeiter" });
  const task = await createNewSilcTask(
    prisma,
    manager,
    worker,
    "Konvoi sichern",
    {
      repeatable: 2,
    },
  );

  await signIn(manager.user);
  await page.goto(`/app/tasks/${task.id}`);
  const completeModal = modal(page, "Erfüllung bestätigen");
  await clickUntilVisible(completeButton(page), completeModal);
  await expect(completeModal.getByText("silc-arbeiter")).toBeVisible();

  /**
   * A parallel completion locks the task row like the action and keeps its
   * transaction open until the test commits it. The order is then certain:
   * the completion of the modal passes the checks of the app, waits for the
   * lock of the task row and sees the parallel completion only after it.
   * The task stays open, thus only the count of the modal tells the two
   * completions apart.
   */
  const parallelCompletion = await startParallelChange(
    prisma,
    async (transaction) => {
      await transaction.$queryRaw`SELECT 1 FROM "Task" WHERE "id" = ${task.id} FOR UPDATE`;
      await completeInDatabase(transaction, task.id, worker.entity.id, {
        closesTask: false,
      });
    },
  );
  try {
    await completeModal.getByRole("button", { name: "Speichern" }).click();
    await parallelCompletion.waitForBlockedStatement();
  } finally {
    await parallelCompletion.commit();
  }

  await expect(
    page.getByText(
      "In der Zwischenzeit wurde bereits eine Erfüllung bestätigt.",
    ),
  ).toBeVisible();

  expect(
    await prisma.silcTransaction.count({ where: { taskId: task.id } }),
  ).toBe(0);
  expect(await prisma.taskCompletion.count()).toBe(1);
  expect(
    await prisma.auditEvent.count({ where: { type: "TASK_COMPLETED_V2" } }),
  ).toBe(0);
});

test("a completion of a task that a different user completed shows the completed task", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const worker = await createCitizen(prisma, { handle: "silc-arbeiter" });
  const task = await createNewSilcTask(
    prisma,
    manager,
    worker,
    "Konvoi sichern",
  );

  await signIn(manager.user);
  await page.goto(`/app/tasks/${task.id}`);
  const completeModal = modal(page, "Erfüllung bestätigen");
  await clickUntilVisible(completeButton(page), completeModal);
  await expect(completeModal.getByText("silc-arbeiter")).toBeVisible();

  await completeInDatabase(prisma, task.id, worker.entity.id, {
    closesTask: true,
  });
  await completeModal.getByRole("button", { name: "Speichern" }).click();

  await expect(completionsHeading(page, "1 / 1")).toBeVisible();
  await expect(completeModal).not.toBeVisible();
  await expect(page.getByText(CLOSED_TASK_TEXT)).toBeVisible();
  expect(
    await prisma.silcTransaction.count({ where: { taskId: task.id } }),
  ).toBe(0);
});

test("an edit of a task that a different user completed shows the message and the completed task", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "citizen;read"],
  });
  const worker = await createCitizen(prisma, { handle: "silc-arbeiter" });
  const task = await createNewSilcTask(
    prisma,
    manager,
    worker,
    "Konvoi sichern",
  );

  await signIn(manager.user);
  await page.goto(`/app/tasks/${task.id}`);
  const assignmentsModal = modal(page, "Zuordnung bearbeiten");
  await clickUntilVisible(
    page.getByRole("button", { name: "Zuordnung bearbeiten" }).first(),
    assignmentsModal,
  );

  await completeInDatabase(prisma, task.id, worker.entity.id, {
    closesTask: true,
  });
  await assignmentsModal.getByRole("button", { name: "Speichern" }).click();

  await expect(completionsHeading(page, "1 / 1")).toBeVisible();
  await expect(assignmentsModal).not.toBeVisible();
  await expect(page.getByText(CLOSED_TASK_TEXT)).toBeVisible();
});

test("taking on a task whose last place a different citizen took shows the message and that citizen", async ({
  page,
  prisma,
  signIn,
}) => {
  const creator = await createCitizen(prisma, {
    handle: "task-auftraggeber",
    permissionStrings: ["task;read"],
  });
  const viewer = await createCitizen(prisma, {
    handle: "task-annehmer",
    permissionStrings: ["task;read"],
  });
  const competitor = await createCitizen(prisma, {
    handle: "schnellere-annehmerin",
  });
  const task = await createTextTask(prisma, creator, "Frachter eskortieren", {
    assignmentLimit: 1,
  });
  /**
   * Stops the refresh of the first visit (see the README), thus the refresh of
   * the action is the only one.
   */
  await prisma.readMarker.create({
    data: { citizenId: viewer.entity.id, taskId: task.id },
  });

  await signIn(viewer.user);
  await page.goto(`/app/tasks/${task.id}`);
  const takeOnButton = page.getByRole("button", { name: "Annehmen" });
  await expect(takeOnButton).toBeEnabled();
  /** One click sends the action once: a second toast fails the check below */
  await waitForAppShellHydration(page);

  await prisma.taskAssignment.create({
    data: {
      taskId: task.id,
      citizenId: competitor.entity.id,
      createdById: competitor.entity.id,
    },
  });
  await takeOnButton.click();
  await expect(
    page.getByText("Dieser Task kann nicht von Weiteren angenommen werden."),
  ).toBeVisible();

  await expect(
    page.getByRole("main").getByText("schnellere-annehmerin"),
  ).toBeVisible();
  await expect(takeOnButton).toBeDisabled();
  expect(
    await prisma.taskAssignment.count({
      where: { taskId: task.id, citizenId: viewer.entity.id },
    }),
  ).toBe(0);
});

test("a citizen takes a task on, gives it up, and a manager cancels and deletes it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "task-verwalter",
    permissionStrings: ["task;read", "task;manage"],
  });
  const worker = await createCitizen(prisma, {
    handle: "task-annehmer",
    permissionStrings: ["task;read"],
  });
  const task = await prisma.task.create({
    data: {
      title: "Frachter eskortieren",
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.NEW_SILC,
      rewardSilcValue: 100,
      createdById: manager.entity.id,
      accessGrants: { create: ownerGrantRows(manager.entity.id) },
    },
  });

  await signIn(worker.user);
  await page.goto(`/app/tasks/${task.id}`);

  await clickUntilVisible(
    page.getByRole("button", { name: "Annehmen" }),
    page.getByRole("button", { name: "Aufgeben" }),
  );
  await expect
    .poll(() =>
      prisma.taskAssignment.count({
        where: { taskId: task.id, citizenId: worker.entity.id },
      }),
    )
    .toBe(1);

  await page.getByRole("button", { name: "Aufgeben" }).click();
  await expect(page.getByRole("button", { name: "Annehmen" })).toBeVisible();
  await expect
    .poll(() => prisma.taskAssignment.count({ where: { taskId: task.id } }))
    .toBe(0);

  await switchUser(manager.user);
  await page.goto(`/app/tasks/${task.id}`);

  const cancelDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    page.getByRole("button", { name: "Task abbrechen" }),
    cancelDialog,
  );
  await cancelDialog.getByRole("button", { name: "Speichern" }).click();

  await expect
    .poll(() => prisma.task.findUniqueOrThrow({ where: { id: task.id } }))
    .toMatchObject({ cancelledAt: expect.any(Date) });

  await page.goto("/app/tasks");
  await expect(page.getByText("Keine Tasks gefunden")).toBeVisible();
  await page.goto("/app/tasks?status=closed");
  await expect(
    page.getByRole("link", { name: /Frachter eskortieren/ }),
  ).toBeVisible();

  await page.goto(`/app/tasks/${task.id}`);
  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    page.getByRole("button", { name: "Task löschen" }),
    deleteDialog,
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText("Keine Tasks gefunden")).toBeVisible();
  await expect(page).toHaveURL(/\/app\/tasks$/);

  await expect
    .poll(() => prisma.task.findUniqueOrThrow({ where: { id: task.id } }))
    .toMatchObject({ deletedAt: expect.any(Date) });

  // The back/forward cache must not show the deleted task again
  await page.goBack();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Task löschen" }),
  ).not.toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/app/tasks/${task.id}$`));

  await page.goto("/app/tasks?status=closed");
  await expect(page.getByText("Keine Tasks für diese Filter.")).toBeVisible();

  await expectAuditEvents(prisma, [
    "TASK_SELF_ASSIGNMENT_CREATED",
    "TASK_SELF_ASSIGNMENT_DELETED",
    "TASK_CANCELLED",
    "TASK_DELETED",
  ]);
});

const createTextTask = (
  prisma: PrismaClient,
  creator: TestCitizen,
  title: string,
  data: Omit<Partial<Prisma.TaskUncheckedCreateInput>, "accessGrants"> = {},
  managerCitizenIds: readonly string[] = [],
) =>
  prisma.task.create({
    data: {
      title,
      visibility: TaskVisibility.PUBLIC,
      rewardType: TaskRewardType.TEXT,
      rewardTypeTextValue: "Ruhm und Ehre",
      createdById: creator.entity.id,
      ...data,
      accessGrants: {
        create: [
          ...ownerGrantRows(creator.entity.id),
          ...managerGrantRows({ citizenIds: managerCitizenIds }),
        ],
      },
    },
  });

/**
 * Opens a new public task as a citizen who reads tasks, and waits until a
 * single click on the page runs its action. The refresh of that action must
 * be the only one: the read marker stops the refresh of the first visit, and
 * the test changes the data only after the visit marked the task as read
 * (the action of the visit refreshes the page when it finds the task gone).
 */
const openTaskAsCitizen = async (
  page: Page,
  prisma: PrismaClient,
  signIn: (user: TestCitizen["user"]) => Promise<void>,
  { isTakenOn }: { readonly isTakenOn: boolean },
) => {
  const creator = await createCitizen(prisma, {
    handle: "task-auftraggeber",
    permissionStrings: ["task;read"],
  });
  const citizen = await createCitizen(prisma, {
    handle: "task-annehmer",
    permissionStrings: ["task;read"],
  });
  const task = await createTextTask(prisma, creator, "Frachter eskortieren", {
    ...(isTakenOn && {
      assignments: {
        create: {
          citizenId: citizen.entity.id,
          createdById: citizen.entity.id,
        },
      },
    }),
  });
  await prisma.readMarker.create({
    data: { citizenId: citizen.entity.id, taskId: task.id },
  });

  await signIn(citizen.user);
  /**
   * The only POST of the visit is the server action of the read marker. Its
   * response starts after the action ran on the server.
   */
  const markAsReadResponse = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === `/app/tasks/${task.id}`,
  );
  await page.goto(`/app/tasks/${task.id}`);
  await markAsReadResponse;
  await expect(
    page.getByRole("button", { name: isTakenOn ? "Aufgeben" : "Annehmen" }),
  ).toBeEnabled();
  await waitForAppShellHydration(page);

  return { creator, citizen, task };
};

test("taking on a task that a different user deleted shows the message and that the task is gone", async ({
  page,
  prisma,
  signIn,
}) => {
  const { creator, task } = await openTaskAsCitizen(page, prisma, signIn, {
    isTakenOn: false,
  });

  await prisma.task.update({
    where: { id: task.id },
    data: { deletedAt: new Date(), deletedById: creator.entity.id },
  });
  await page.getByRole("button", { name: "Annehmen" }).click();

  await expect(page.getByText("Task nicht gefunden")).toBeVisible();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  expect(
    await prisma.taskAssignment.count({ where: { taskId: task.id } }),
  ).toBe(0);
});

test("taking on a task that a different tab took on shows the assignment", async ({
  page,
  prisma,
  signIn,
}) => {
  const { citizen, task } = await openTaskAsCitizen(page, prisma, signIn, {
    isTakenOn: false,
  });

  await prisma.taskAssignment.create({
    data: {
      taskId: task.id,
      citizenId: citizen.entity.id,
      createdById: citizen.entity.id,
    },
  });
  await page.getByRole("button", { name: "Annehmen" }).click();

  await expect(page.getByRole("button", { name: "Aufgeben" })).toBeEnabled();
  expect(
    await prisma.taskAssignment.count({ where: { taskId: task.id } }),
  ).toBe(1);
  expect(
    await prisma.auditEvent.count({
      where: { type: "TASK_SELF_ASSIGNMENT_CREATED" },
    }),
  ).toBe(0);
});

test("giving up a task that a different tab gave up shows the message and the open task", async ({
  page,
  prisma,
  signIn,
}) => {
  const { task } = await openTaskAsCitizen(page, prisma, signIn, {
    isTakenOn: true,
  });

  await prisma.taskAssignment.deleteMany({ where: { taskId: task.id } });
  await page.getByRole("button", { name: "Aufgeben" }).click();

  await expect(
    page.getByText("Du hast diesen Task nicht angenommen."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Annehmen" })).toBeEnabled();
  expect(
    await prisma.auditEvent.count({
      where: { type: "TASK_SELF_ASSIGNMENT_DELETED" },
    }),
  ).toBe(0);
});

test("a citizen sees exactly the tasks they may see, in each list and on the task page, and a citizen without task permission still gets the dashboard", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const creator = await createCitizen(prisma, {
    handle: "task-auftraggeber",
    permissionStrings: ["task;read"],
  });
  const viewer = await createCitizen(prisma, {
    handle: "task-leser",
    permissionStrings: ["task;read"],
  });
  const outsider = await createCitizen(prisma, { handle: "einfacher-buerger" });
  const memberRole = await createRole(prisma);
  await assignRole(prisma, viewer.entity, memberRole);
  const outsiderRole = await createRole(prisma);

  const visibleTitles = [
    "Frachter bewachen",
    "Mitglieder-Minenfeld",
    "Offene Reparatur",
  ];
  await createTextTask(prisma, creator, "Frachter bewachen");
  await createTextTask(prisma, creator, "Mitglieder-Minenfeld", {
    hiddenForOtherRoles: true,
    requiredRoles: { connect: { id: memberRole.id } },
  });
  await createTextTask(prisma, creator, "Offene Reparatur", {
    hiddenForOtherRoles: false,
    requiredRoles: { connect: { id: outsiderRole.id } },
  });
  const secretTask = await createTextTask(
    prisma,
    creator,
    "Geheime Aufklaerung",
    {
      hiddenForOtherRoles: true,
      requiredRoles: { connect: { id: outsiderRole.id } },
    },
  );
  await createTextTask(prisma, viewer, "Eigene Patrouille", {
    visibility: TaskVisibility.PERSONALIZED,
  });
  await createTextTask(prisma, creator, "Zugewiesene Eskorte", {
    visibility: TaskVisibility.PERSONALIZED,
    assignments: {
      create: {
        citizenId: viewer.entity.id,
        createdById: creator.entity.id,
      },
    },
  });
  await createTextTask(prisma, creator, "Erledigter Transport", {
    completedAt: new Date(),
  });
  await createTextTask(prisma, creator, "Erledigte Fremdbergung", {
    visibility: TaskVisibility.PERSONALIZED,
    completedAt: new Date(),
  });
  // The newest tasks are hidden: the "Neue Tasks" tile must still fill
  // its five places with visible tasks
  const hiddenTasks = [];
  for (let taskNumber = 1; taskNumber <= 5; taskNumber++) {
    hiddenTasks.push(
      await createTextTask(
        prisma,
        creator,
        `Verdeckter Auftrag ${taskNumber}`,
        {
          visibility: TaskVisibility.PERSONALIZED,
        },
      ),
    );
  }

  await signIn(viewer.user);

  await page.goto("/app/tasks");
  for (const title of [
    ...visibleTitles,
    "Eigene Patrouille",
    "Zugewiesene Eskorte",
  ])
    await expect(
      page.getByRole("link", { name: new RegExp(title) }),
    ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Geheime Aufklaerung|Verdeckter Auftrag/ }),
  ).toHaveCount(0);

  await page.goto("/app/tasks?status=closed");
  await expect(
    page.getByRole("link", { name: /Erledigter Transport/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Erledigte Fremdbergung/ }),
  ).toHaveCount(0);

  await page.goto("/app/dashboard");
  const newTasksTile = sectionByHeading(page, "Neue Tasks");
  await expect(newTasksTile).toBeVisible();
  for (const title of visibleTitles)
    await expect(newTasksTile).toContainText(title);
  await expect(newTasksTile).not.toContainText("Verdeckter Auftrag");

  for (const hiddenTask of [secretTask, ...hiddenTasks]) {
    await page.goto(`/app/tasks/${hiddenTask.id}`);
    await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  }

  await switchUser(outsider.user);
  await page.goto("/app/dashboard");
  await expect(page.getByRole("heading", { name: "Spynet" })).toBeVisible();
  await expect(page.getByText(FORBIDDEN_TEXT)).not.toBeVisible();
});

test("the filter of the managed tasks lists the own and the managed tasks", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "task-verwalterin",
    permissionStrings: ["task;read"],
  });
  const creator = await createCitizen(prisma, {
    handle: "task-ersteller",
    permissionStrings: ["task;read"],
  });
  await createTextTask(prisma, viewer, "Eigene Wartung");
  await createTextTask(prisma, creator, "Verwaltete Bergung", {}, [
    viewer.entity.id,
  ]);
  await createTextTask(prisma, creator, "Fremde Lieferung");

  await signIn(viewer.user);
  await page.goto("/app/tasks?managed_by=me");

  for (const title of ["Eigene Wartung", "Verwaltete Bergung"])
    await expect(
      page.getByRole("link", { name: new RegExp(title) }),
    ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Fremde Lieferung/ }),
  ).toHaveCount(0);
});

test("a required role counts through an inherited role, and a role with levels only at its maximum level", async ({
  page,
  prisma,
  signIn,
}) => {
  const creator = await createCitizen(prisma, {
    handle: "task-auftraggeber",
    permissionStrings: ["task;read"],
  });
  const pilot = await createCitizen(prisma, {
    handle: "task-pilotin",
    permissionStrings: ["task;read"],
  });
  const requiredRole = await createRole(prisma);
  const inheritingRole = await createRole(prisma);
  await prisma.role.update({
    where: { id: inheritingRole.id },
    data: { inherits: { connect: { id: requiredRole.id } } },
  });
  await assignRole(prisma, pilot.entity, inheritingRole);
  const leveledRole = await createRole(prisma);
  await prisma.role.update({
    where: { id: leveledRole.id },
    data: { maxLevel: 3 },
  });
  const leveledAssignment = await prisma.roleAssignment.create({
    data: {
      citizenId: pilot.entity.id,
      roleId: leveledRole.id,
      currentLevel: 1,
    },
  });
  const inheritedRoleTask = await createTextTask(
    prisma,
    creator,
    "Veteranen-Eskorte",
    {
      hiddenForOtherRoles: true,
      requiredRoles: { connect: { id: requiredRole.id } },
    },
  );
  const hiddenLeveledTask = await createTextTask(
    prisma,
    creator,
    "Piloten-Pruefung",
    {
      hiddenForOtherRoles: true,
      requiredRoles: { connect: { id: leveledRole.id } },
    },
  );
  const openLeveledTask = await createTextTask(
    prisma,
    creator,
    "Offener Testflug",
    {
      hiddenForOtherRoles: false,
      requiredRoles: { connect: { id: leveledRole.id } },
    },
  );

  await signIn(pilot.user);
  await page.goto("/app/tasks");
  await expect(
    page.getByRole("link", { name: /Veteranen-Eskorte/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Offener Testflug/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Piloten-Pruefung/ }),
  ).toHaveCount(0);

  await page.goto(`/app/tasks/${inheritedRoleTask.id}`);
  await clickUntilVisible(
    page.getByRole("button", { name: "Annehmen" }),
    page.getByRole("button", { name: "Aufgeben" }),
  );
  await expect
    .poll(() =>
      prisma.taskAssignment.count({
        where: { taskId: inheritedRoleTask.id, citizenId: pilot.entity.id },
      }),
    )
    .toBe(1);

  await page.goto(`/app/tasks/${hiddenLeveledTask.id}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await page.goto(`/app/tasks/${openLeveledTask.id}`);
  await expect(page.getByRole("button", { name: "Annehmen" })).toBeDisabled();

  await prisma.roleAssignment.update({
    where: { id: leveledAssignment.id },
    data: { currentLevel: 3 },
  });

  await page.goto(`/app/tasks/${hiddenLeveledTask.id}`);
  await expect(
    page.getByText("Piloten-Pruefung", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Annehmen" })).toBeEnabled();
});
