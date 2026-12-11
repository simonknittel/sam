import { expectAuditEvents } from "../fixtures/audit";
import {
  assignRole,
  createCitizen,
  createRole,
  createRoleTag,
} from "../fixtures/factories";
import {
  clickUntilUrl,
  clickUntilVisible,
  closeRolePicker,
  FORBIDDEN_TEXT,
  modal,
  NOT_FOUND_TEXT,
  openRolePicker,
  pickRole,
  RESOURCE_NOT_FOUND_TEXT,
  rolePickerChips,
  rolePickerOption,
  rolePickerTag,
  SAVED_TEXT,
  searchRolePicker,
  sectionByHeading,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { recordServerActions } from "../fixtures/server-actions";
import { expect, test } from "../fixtures/test";

/** Mirrors `SAVE_DEBOUNCE` of UpdateRolesForm */
const ROLE_SAVE_DEBOUNCE = 1_000;

test("a role created and assigned through the UI grants its permission", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: [
      "role;manage",
      "citizen;read",
      "otherRole;read;roleId=*",
      "otherRole;assign;roleId=*",
    ],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });

  await signIn(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();

  await switchUser(admin.user);
  await page.goto("/app/iam/roles");
  await clickUntilVisible(
    page.getByRole("button", { name: "Neue Rolle" }),
    modal(page, "Neue Rolle"),
  );
  await modal(page, "Neue Rolle").getByLabel("Name").fill("Aufgabenleser");
  await modal(page, "Neue Rolle")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(1);
  await expect(modal(page, "Neue Rolle")).not.toBeVisible();
  await expectAuditEvents(prisma, ["ROLE_CREATED"]);
  /** The next save shows the same text, thus this toast must go first */
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(0);

  await clickUntilUrl(
    page,
    page.getByRole("link", { name: "Aufgabenleser" }),
    /\/app\/roles\/[a-z0-9]+$/,
  );
  await clickUntilUrl(
    page,
    page.getByRole("link", { name: "Berechtigungen" }),
    /\/permissions$/,
  );
  const taskReadLabel = toggleLabel(
    page,
    page.locator('input[name="task;read"]'),
  );
  await clickUntilVisible(
    page.getByRole("tab", { name: "Tasks" }),
    taskReadLabel,
  );
  await taskReadLabel.click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const role = await prisma.role.findFirst({
    where: { name: "Aufgabenleser" },
    include: { permissionStrings: true },
  });
  expect(
    role?.permissionStrings.map(({ permissionString }) => permissionString),
  ).toContain("task;read");

  await page.goto(`/app/spynet/citizen/${member.entity.id}/roles`);
  await clickUntilVisible(
    page.getByRole("button", { name: "Bearbeiten" }),
    modal(page, "Rollen hinzufügen oder entfernen"),
  );
  await rolePickerOption(
    modal(page, "Rollen hinzufügen oder entfernen"),
    "Aufgabenleser",
  ).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await page.getByRole("button", { name: "Schließen" }).click();
  await expect(
    modal(page, "Rollen hinzufügen oder entfernen"),
  ).not.toBeVisible();
  // Badge in the roles tile plus the new entry in the roles history
  await expect(page.getByText("Aufgabenleser").first()).toBeVisible();

  await switchUser(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText("Keine Tasks gefunden")).toBeVisible();
  await expect(page.getByText(FORBIDDEN_TEXT)).not.toBeVisible();
});

test("a role name that exists already shows the error in the create dialog", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage"],
  });
  await createRole(prisma, { name: "Aufgabenleser" });

  await signIn(admin.user);
  await page.goto("/app/iam/roles");
  const createDialog = modal(page, "Neue Rolle");
  await clickUntilVisible(
    page.getByRole("button", { name: "Neue Rolle" }),
    createDialog,
  );
  const nameInput = createDialog.getByLabel("Name");
  await nameInput.fill("Aufgabenleser");
  await createDialog.getByRole("button", { name: "Speichern" }).click();

  await expect(createDialog.getByRole("alert")).toHaveText(
    "Eine Rolle mit diesem Namen existiert bereits.",
  );
  await expect(nameInput).toHaveValue("Aufgabenleser");
  expect(await prisma.role.count({ where: { name: "Aufgabenleser" } })).toBe(1);
  expect(
    await prisma.auditEvent.count({ where: { type: "ROLE_CREATED" } }),
  ).toBe(0);
});

test("a role from the create menu shows in a role list that stays on the page", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: [
      "role;manage",
      "silcSetting;manage",
      "otherRole;read;roleId=*",
    ],
  });

  await signIn(admin.user);
  await page.goto("/app/silc/settings");
  await waitForAppShellHydration(page);

  /**
   * The role picker of a salary row gets its roles from the roles context and
   * from tRPC.
   */
  const salaryTile = sectionByHeading(page, "Gehälter");
  const addSalaryRow = salaryTile.getByRole("button", { name: "Neu" });
  await expect(addSalaryRow).toBeVisible();
  await addSalaryRow.click();
  const rolePickerTrigger = salaryTile.getByRole("button", {
    name: "Rolle auswählen",
  });
  await expect(rolePickerTrigger).toBeEnabled();

  const createMenu = page.getByRole("dialog", { name: "Neu erstellen" });
  await clickUntilVisible(
    page.getByRole("button", { name: "Neu", exact: true, expanded: false }),
    createMenu,
  );
  await createMenu.getByRole("button", { name: "Rolle", exact: true }).click();
  const createDialog = modal(page, "Neue Rolle");
  await createDialog.getByLabel("Name").fill("Gehaltsrolle");
  await createDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toHaveCount(1);
  await expect(createDialog).not.toBeVisible();

  const rolePicker = await openRolePicker(rolePickerTrigger);
  await expect(rolePickerOption(rolePicker, "Gehaltsrolle")).toBeVisible();
});

test("a role ticked right before the role dialog closes is still saved", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: [
      "citizen;read",
      "otherRole;read;roleId=*",
      "otherRole;assign;roleId=*",
    ],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });
  const firstRole = await createRole(prisma, { name: "Erste Rolle" });
  const secondRole = await createRole(prisma, { name: "Zweite Rolle" });

  await signIn(admin.user);
  await page.goto(`/app/spynet/citizen/${member.entity.id}/roles`);

  const rolesDialog = modal(page, "Rollen hinzufügen oder entfernen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Bearbeiten" }),
    rolesDialog,
  );

  /**
   * The open dialog hides the page from the accessibility tree, thus the
   * tile behind it is found by its markup.
   */
  const rolesTile = page
    .locator("section")
    .filter({ has: page.locator("h2", { hasText: /^Rollen$/ }) });

  await rolePickerOption(rolesDialog, "Erste Rolle").click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(rolesTile.getByText("Erste Rolle")).toBeVisible();
  await expect(rolePickerOption(rolesDialog, "Erste Rolle")).toHaveAttribute(
    "aria-selected",
    "true",
  );

  await rolePickerOption(rolesDialog, "Zweite Rolle").click();
  await rolesDialog.getByRole("button", { name: "Schließen" }).click();
  await expect(rolesDialog).not.toBeVisible();

  await expect(rolesTile.getByText("Zweite Rolle")).toBeVisible();
  await expect
    .poll(() =>
      prisma.roleAssignment
        .findMany({
          where: { citizenId: member.entity.id },
          select: { roleId: true },
        })
        .then((assignments) =>
          assignments.map(({ roleId }) => roleId).toSorted(),
        ),
    )
    .toEqual([member.role.id, firstRole.id, secondRole.id].toSorted());
});

test("roles ticked within the debounce share one save, also with a search between them", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: [
      "citizen;read",
      "otherRole;read;roleId=*",
      "otherRole;assign;roleId=*",
    ],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });
  const firstRole = await createRole(prisma, { name: "Erste Rolle" });
  const secondRole = await createRole(prisma, { name: "Zweite Rolle" });

  await signIn(admin.user);
  const rolesPage = `/app/spynet/citizen/${member.entity.id}/roles`;
  await page.clock.install();
  await page.goto(rolesPage);

  const rolesDialog = modal(page, "Rollen hinzufügen oder entfernen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Bearbeiten" }),
    rolesDialog,
  );
  await expect(rolePickerOption(rolesDialog, "Zweite Rolle")).toBeVisible();

  /**
   * The time stops before the first role, thus all steps are in the
   * debounce, also on a slow machine. The clock cannot go back, thus it
   * stops one second after the current time of the page.
   */
  const pageTime = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(pageTime + 1_000);

  const saves = recordServerActions(page, rolesPage);
  await rolePickerOption(rolesDialog, "Erste Rolle").click();
  /** The search renders the form again while the first role waits */
  await searchRolePicker(rolesDialog, "Zweite");
  await rolePickerOption(rolesDialog, "Zweite Rolle").click();
  await page.clock.runFor(ROLE_SAVE_DEBOUNCE);
  await page.clock.resume();

  await expect
    .poll(() =>
      prisma.roleAssignment
        .findMany({
          where: { citizenId: member.entity.id },
          select: { roleId: true },
        })
        .then((assignments) =>
          assignments.map(({ roleId }) => roleId).toSorted(),
        ),
    )
    .toEqual([member.role.id, firstRole.id, secondRole.id].toSorted());
  expect(saves).toHaveLength(1);
});

test("a tag in the role dialog filters the roles and saves nothing, and a role in the filter is saved", async ({
  page,
  prisma,
  signIn,
}) => {
  const pilotRole = await createRole(prisma, { name: "Pilot" });
  const engineerRole = await createRole(prisma, { name: "Ingenieur" });
  const commanderRole = await createRole(prisma, { name: "Kommandant" });
  const traderRole = await createRole(prisma, { name: "Händler" });
  await createRoleTag(prisma, {
    name: "Crew",
    roles: [pilotRole, engineerRole, commanderRole],
  });
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: [
      "citizen;read",
      "otherRole;read;roleId=*",
      `otherRole;assign;roleId=${pilotRole.id}`,
      `otherRole;assign;roleId=${engineerRole.id}`,
      `otherRole;assign;roleId=${traderRole.id}`,
      /** The dialog offers this role, but the admin may not give it */
      `otherRole;dismiss;roleId=${commanderRole.id}`,
    ],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });

  await signIn(admin.user);
  const rolesPage = `/app/spynet/citizen/${member.entity.id}/roles`;
  await page.clock.install();
  await page.goto(rolesPage);

  const rolesDialog = modal(page, "Rollen hinzufügen oder entfernen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Bearbeiten" }),
    rolesDialog,
  );
  const options = rolesDialog.getByRole("option");
  await expect(options).toHaveText([
    "Händler",
    "Ingenieur",
    "Kommandant",
    "Pilot",
  ]);
  await expect(rolePickerOption(rolesDialog, "Kommandant")).toHaveAttribute(
    "aria-disabled",
    "true",
  );

  /**
   * The time stops before the tag, thus a save would start within the
   * debounce that the test runs below
   */
  const pageTime = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(pageTime + 1_000);
  const saves = recordServerActions(page, rolesPage);

  const crewTag = rolePickerTag(rolesDialog, "Crew");
  await crewTag.click();
  await expect(crewTag).toHaveAttribute("aria-pressed", "true");
  await expect(options).toHaveText(["Ingenieur", "Kommandant", "Pilot"]);
  await expect(rolesDialog.getByRole("option", { selected: true })).toHaveCount(
    0,
  );
  await page.clock.runFor(ROLE_SAVE_DEBOUNCE);
  expect(saves).toHaveLength(0);

  await rolePickerOption(rolesDialog, "Pilot").click();
  await crewTag.click();
  await expect(crewTag).toHaveAttribute("aria-pressed", "false");
  await expect(options).toHaveCount(4);
  await expect(rolePickerOption(rolesDialog, "Pilot")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.clock.runFor(ROLE_SAVE_DEBOUNCE);
  await page.clock.resume();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() =>
      prisma.roleAssignment
        .findMany({
          where: { citizenId: member.entity.id },
          select: { roleId: true },
        })
        .then((assignments) =>
          assignments.map(({ roleId }) => roleId).toSorted(),
        ),
    )
    .toEqual([member.role.id, pilotRole.id].toSorted());
  expect(saves).toHaveLength(1);
});

test("deleting a role takes its permissions away from its members", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const member = await createCitizen(prisma, {
    handle: "task-worker",
    permissionStrings: ["task;read"],
  });

  await signIn(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText("Keine Tasks gefunden")).toBeVisible();

  await switchUser(admin.user);
  await page.goto(`/app/roles/${member.role.id}`);

  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    sectionByHeading(page, "Danger Zone").getByRole("button", {
      name: "Löschen",
    }),
    deleteDialog,
  );
  await expect(page.getByText("Rolle löschen?")).toBeVisible();
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();

  await expect
    .poll(() => prisma.role.count({ where: { id: member.role.id } }))
    .toBe(0);
  await expect(page).toHaveURL("/app/iam/roles");

  // The back/forward cache must not show the deleted role again
  await page.goBack();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(page).toHaveURL(`/app/roles/${member.role.id}`);

  await switchUser(member.user);
  await page.goto("/app/tasks");
  await expect(page).toHaveURL("/clearance");

  await expectAuditEvents(prisma, ["ROLE_DELETED"]);
});

test("an inherited role hands its permissions down to the inheriting one", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });
  const taskRole = await createRole(prisma, {
    name: "Aufgabenleser",
    permissionStrings: ["task;read"],
  });

  await signIn(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();

  await switchUser(admin.user);
  await page.goto(`/app/roles/${member.role.id}/inheritance`);
  const inherits = sectionByHeading(page, "Erbt von");
  const popover = await openRolePicker(
    inherits.getByRole("button", { name: "Rolle auswählen" }),
  );
  await expect(rolePickerOption(popover, member.role.name)).toHaveCount(0);
  await rolePickerOption(popover, taskRole.name).click();
  await closeRolePicker(popover);
  await expect(rolePickerChips(inherits)).toHaveText([taskRole.name]);
  await inherits.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const inheriting = await prisma.role.findUniqueOrThrow({
    where: { id: member.role.id },
    include: { inherits: { select: { id: true } } },
  });
  expect(inheriting.inherits.map(({ id }) => id)).toEqual([taskRole.id]);

  await switchUser(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText("Keine Tasks gefunden")).toBeVisible();

  await expectAuditEvents(prisma, ["ROLE_INHERITANCE_UPDATED"]);
});

test("the inheritance tab shows and changes the roles that inherit the role", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const taskRole = await createRole(prisma, { name: "Aufgabenleser" });
  const pilot = await createRole(prisma, { name: "Pilot" });
  const gunner = await createRole(prisma, { name: "Schütze" });
  await prisma.role.update({
    where: { id: pilot.id },
    data: { inherits: { connect: { id: taskRole.id } } },
  });

  await signIn(admin.user);
  await page.goto(`/app/roles/${taskRole.id}/inheritance`);
  await waitForAppShellHydration(page);
  const inheritedBy = sectionByHeading(page, "Vererbt an");
  await expect(rolePickerChips(inheritedBy)).toHaveText([pilot.name]);
  await expect(rolePickerChips(sectionByHeading(page, "Erbt von"))).toHaveCount(
    0,
  );

  const popover = await openRolePicker(
    inheritedBy.getByRole("button", { name: "Rolle auswählen" }),
  );
  await expect(rolePickerOption(popover, taskRole.name)).toHaveCount(0);
  await rolePickerOption(popover, gunner.name).click();
  await closeRolePicker(popover);
  await rolePickerChips(inheritedBy).filter({ hasText: pilot.name }).click();
  await expect(rolePickerChips(inheritedBy)).toHaveText([gunner.name]);
  await inheritedBy.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const inherited = await prisma.role.findUniqueOrThrow({
    where: { id: taskRole.id },
    select: { inheritedBy: { select: { id: true } } },
  });
  expect(inherited.inheritedBy.map(({ id }) => id)).toEqual([gunner.id]);
  await expectAuditEvents(prisma, ["ROLE_INHERITING_ROLES_UPDATED"]);
});

test("the permission matrix grants and revokes a permission with a single checkbox", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });

  await signIn(admin.user);
  await page.goto("/app/iam/permission-matrix");
  await waitForAppShellHydration(page);

  /**
   * The matrix has no visible labels — its checkboxes carry the role and
   * the permission in the name the form submits.
   */
  const taskReadCheckbox = page.locator(
    `input[name="${member.role.id}_task;read"]`,
  );
  await toggleLabel(page, taskReadCheckbox).click();
  await expect(taskReadCheckbox).toBeChecked();

  const countTaskReadPermissions = () =>
    prisma.permissionString.count({
      where: { roleId: member.role.id, permissionString: "task;read" },
    });
  await expect.poll(countTaskReadPermissions).toBe(1);

  await switchUser(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText("Keine Tasks gefunden")).toBeVisible();

  await switchUser(admin.user);
  await page.goto("/app/iam/permission-matrix");
  await waitForAppShellHydration(page);
  await expect(taskReadCheckbox).toBeChecked();
  await toggleLabel(page, taskReadCheckbox).click();
  await expect(taskReadCheckbox).not.toBeChecked();
  await expect.poll(countTaskReadPermissions).toBe(0);

  await switchUser(member.user);
  await page.goto("/app/tasks");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
});

test("two tabs that grant the same permission create one row", async ({
  context,
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });

  await signIn(admin.user);
  const secondPage = await context.newPage();
  for (const tab of [page, secondPage]) {
    await tab.goto("/app/iam/permission-matrix");
    await waitForAppShellHydration(tab);
  }

  for (const tab of [page, secondPage]) {
    const checkbox = tab.locator(`input[name="${member.role.id}_task;read"]`);
    await toggleLabel(tab, checkbox).click();
    await expect(checkbox).toBeChecked();
  }

  await expect
    .poll(() =>
      prisma.auditEvent.count({
        where: { type: "ROLE_PERMISSION_TOGGLED" },
      }),
    )
    .toBe(2);
  expect(
    await prisma.permissionString.count({
      where: { roleId: member.role.id, permissionString: "task;read" },
    }),
  ).toBe(1);
});

test("the inheritance matrix wires two roles together with a single checkbox", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });
  const taskRole = await createRole(prisma, {
    name: "Aufgabenleser",
    permissionStrings: ["task;read"],
  });

  await signIn(admin.user);
  await page.goto("/app/iam/inheritance-matrix");
  await waitForAppShellHydration(page);

  const cell = page.locator(`input[name="${member.role.id}_${taskRole.id}"]`);
  await toggleLabel(page, cell).click();
  await expect(cell).toBeChecked();

  const inheritedRoleIds = () =>
    prisma.role
      .findUniqueOrThrow({
        where: { id: member.role.id },
        select: { inherits: { select: { id: true } } },
      })
      .then(({ inherits }) => inherits.map(({ id }) => id));

  await expect.poll(inheritedRoleIds).toEqual([taskRole.id]);

  await page.goto(`/app/roles/${member.role.id}/inheritance`);
  await expect(rolePickerChips(sectionByHeading(page, "Erbt von"))).toHaveText([
    taskRole.name,
  ]);

  await page.goto("/app/iam/inheritance-matrix");
  await waitForAppShellHydration(page);
  await toggleLabel(page, cell).click();
  await expect(cell).not.toBeChecked();
  await expect.poll(inheritedRoleIds).toEqual([]);

  await expect(
    page.locator(`input[name="${member.role.id}_${member.role.id}"]`),
  ).toHaveCount(0);

  await expectAuditEvents(prisma, ["ROLE_INHERITANCE_TOGGLED"]);
});

test("saving the permissions of a role that a different user deleted shows the error and the current page", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const role = await createRole(prisma, { name: "Kurzlebige Rolle" });

  await signIn(admin.user);
  await page.goto(`/app/roles/${role.id}/permissions`);
  await waitForAppShellHydration(page);
  const saveButton = page.getByRole("button", { name: "Speichern" });
  await expect(saveButton).toBeVisible();

  await prisma.role.delete({ where: { id: role.id } });

  /** The refresh removes the form, thus the error shows as a toast */
  await saveButton.click();
  await expect(page.getByText(RESOURCE_NOT_FOUND_TEXT)).toBeVisible();
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(page).toHaveURL(`/app/roles/${role.id}/permissions`);

  expect(
    await prisma.auditEvent.count({
      where: { type: "ROLE_PERMISSIONS_UPDATED" },
    }),
  ).toBe(0);
});

test("an inheritance of a role that a different user deleted shows the error and the current matrix", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const member = await createCitizen(prisma, { handle: "task-worker" });
  const deletedRole = await createRole(prisma, { name: "Kurzlebige Rolle" });

  await signIn(admin.user);
  await page.goto("/app/iam/inheritance-matrix");
  await waitForAppShellHydration(page);
  const cell = page.locator(
    `input[name="${member.role.id}_${deletedRole.id}"]`,
  );
  await expect(cell).toHaveCount(1);

  await prisma.role.delete({ where: { id: deletedRole.id } });

  await toggleLabel(page, cell).click();
  await expect(page.getByText(RESOURCE_NOT_FOUND_TEXT)).toBeVisible();
  await expect(cell).toHaveCount(0);
  await expect(page.getByText("Kurzlebige Rolle")).toHaveCount(0);

  expect(
    await prisma.auditEvent.count({
      where: { type: "ROLE_INHERITANCE_TOGGLED" },
    }),
  ).toBe(0);
});

test("removing a role that a different user removed shows the error and the current roles", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "rollen-admin",
    permissionStrings: [
      "citizen;read",
      "otherRole;read;roleId=*",
      "otherRole;dismiss;roleId=*",
    ],
  });
  const member = await createCitizen(prisma, { handle: "rollen-mitglied" });
  const role = await createRole(prisma, { name: "Testrolle" });
  await assignRole(prisma, member.entity, role);

  await signIn(admin.user);
  await page.goto(`/app/spynet/citizen/${member.entity.id}/roles`);
  await waitForAppShellHydration(page);

  const badge = page.getByRole("button").filter({ hasText: "Testrolle" });
  const popover = page.getByRole("dialog", { name: "Rollendetails" });
  await clickUntilVisible(badge, popover);

  await prisma.roleAssignment.delete({
    where: {
      citizenId_roleId: { citizenId: member.entity.id, roleId: role.id },
    },
  });

  const dialog = page.getByRole("alertdialog", { name: "Rolle entfernen?" });
  await popover.getByRole("button", { name: "Entfernen" }).click();
  await dialog.getByRole("button", { name: "Entfernen" }).click();

  /** The refresh removes the badge, thus the error shows as a toast */
  await expect(page.getByText(RESOURCE_NOT_FOUND_TEXT)).toBeVisible();
  await expect(badge).toHaveCount(0);

  expect(
    await prisma.roleAssignmentChange.count({
      where: { citizenId: member.entity.id, roleId: role.id },
    }),
  ).toBe(0);
  expect(
    await prisma.auditEvent.count({
      where: { type: "ROLE_ASSIGNMENT_DELETED" },
    }),
  ).toBe(0);
});

test("the rules of a role take their target from the role picker, also all roles", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "iam-admin",
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
  const role = await createRole(prisma, { name: "Personalrolle" });
  const targetRole = await createRole(prisma, { name: "Zielrolle" });

  await signIn(admin.user);
  await page.goto(`/app/roles/${role.id}/permissions`);
  await waitForAppShellHydration(page);
  const ruleHeading = page.getByRole("heading", {
    name: "Diese Rolle kann folgende Rollen ...",
  });
  const otherTab = page.getByRole("tab", { name: "Sonstiges" });
  await clickUntilVisible(otherTab, ruleHeading);

  const createRule = page.getByRole("button", { name: "Regel erstellen" });
  /** A picker with a selection has the name of the selection */
  const emptyPickers = page.getByRole("button", { name: "Rolle auswählen" });
  const operations = page
    .locator("select")
    .filter({ has: page.locator('option[value="assign"]') });
  const isFormValid = () =>
    page
      .locator("form")
      .filter({ has: createRule })
      .evaluate((form: HTMLFormElement) => form.checkValidity());

  await createRule.click();
  await operations.first().selectOption("read");
  expect(await isFormValid()).toBe(false);

  /** The entry "Alle" is the rule target `*` */
  await pickRole(emptyPickers.first(), "Alle");
  expect(await isFormValid()).toBe(true);

  await createRule.click();
  await pickRole(emptyPickers.first(), targetRole.name);
  await operations.nth(1).selectOption("assign");

  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(async () => {
      const permissionStrings = await prisma.permissionString.findMany({
        where: { roleId: role.id },
        select: { permissionString: true },
      });
      return permissionStrings
        .map(({ permissionString }) => permissionString)
        .toSorted();
    })
    .toEqual(
      [
        "otherRole;read;roleId=*",
        `otherRole;assign;roleId=${targetRole.id}`,
      ].toSorted(),
    );
  await expectAuditEvents(prisma, ["ROLE_PERMISSIONS_UPDATED"]);

  await page.reload();
  await waitForAppShellHydration(page);
  await clickUntilVisible(otherTab, ruleHeading);
  await expect(
    page.getByRole("button", { name: "Alle", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: targetRole.name, exact: true }),
  ).toBeVisible();
});

test("a tag on the inheritance tab shows also the roles that the manager cannot see", async ({
  page,
  prisma,
  signIn,
}) => {
  // role;manage without otherRole;read: the manager sees no role badge
  const manager = await createCitizen(prisma, {
    handle: "iam-verwalter",
    permissionStrings: ["role;manage"],
  });
  const role = await createRole(prisma, { name: "Staffelführung" });
  const pilot = await createRole(prisma, { name: "Pilot" });
  const gunner = await createRole(prisma, { name: "Schütze" });
  await createRoleTag(prisma, { name: "Flugstaffel", roles: [pilot, gunner] });

  await signIn(manager.user);
  await page.goto(`/app/roles/${role.id}/inheritance`);
  await waitForAppShellHydration(page);
  const inherits = sectionByHeading(page, "Erbt von");
  const popover = await openRolePicker(
    inherits.getByRole("button", { name: "Rolle auswählen" }),
  );
  await rolePickerTag(popover, "Flugstaffel").click();
  await expect(popover.getByRole("option")).toHaveText(["Pilot", "Schütze"]);
  await expect(rolePickerChips(inherits)).toHaveCount(0);
  await rolePickerOption(popover, "Schütze").click();
  await closeRolePicker(popover);
  await expect(rolePickerChips(inherits)).toHaveText(["Schütze"]);
  await inherits.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const inheriting = await prisma.role.findUniqueOrThrow({
    where: { id: role.id },
    select: { inherits: { select: { id: true } } },
  });
  expect(inheriting.inherits.map(({ id }) => id)).toEqual([gunner.id]);
  await expectAuditEvents(prisma, ["ROLE_INHERITANCE_UPDATED"]);
});
