import type { Locator, Page } from "@playwright/test";
import {
  ConfirmationStatus,
  type PrismaClient,
} from "@sam-monorepo/database/client";
import {
  assignRole,
  createCitizen,
  createRole,
  ONE_MINUTE_MS,
} from "../fixtures/factories";
import {
  clickUntilUrl,
  clickUntilVisible,
  DELETED_TEXT,
  FORBIDDEN_TEXT,
  modal,
  openRolePicker,
  pickFilterOption,
  RESOURCE_NOT_FOUND_TEXT,
  rolePickerChips,
  rolePickerOption,
  sectionByHeading,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

interface CitizenTab {
  readonly label: string;
  readonly path: string;
}

/** The tabs that each need a permission of their own */
const GATED_CITIZEN_TABS: readonly CitizenTab[] = [
  { label: "Organisationen", path: "/organizations" },
  { label: "Flotte", path: "/fleet" },
  { label: "SILC", path: "/silc" },
  { label: "Strafpunkte", path: "/penalty-points" },
];

test("each citizen detail tab opens only with its permission, and the own SILC and Strafpunkte tabs need only the permissions for the own citizen", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "spynet-agent",
    permissionStrings: [
      "citizen;read",
      "organizationMembership;read",
      "otherShips;read",
      "silcTransactionOfOtherCitizen;read",
      "penaltyEntry;read",
    ],
  });
  const restrictedViewer = await createCitizen(prisma, {
    handle: "spynet-anwaerter",
    permissionStrings: [
      "citizen;read",
      "silcTransactionOfCurrentCitizen;read",
      "ownPenaltyEntry;read",
    ],
  });
  const target = await createCitizen(prisma, { handle: "zielperson" });
  const tabLink = (tab: CitizenTab) =>
    page.getByRole("link", { name: tab.label, exact: true });
  /**
   * Every tab renders the citizen's header, so waiting for it is what
   * separates "nothing forbidden here" from "nothing rendered yet".
   */
  const openTab = async (
    citizenId: string,
    handle: string,
    tab: CitizenTab,
  ) => {
    await clickUntilUrl(
      page,
      tabLink(tab),
      `/app/spynet/citizen/${citizenId}${tab.path}`,
    );
    await expect(page.getByRole("heading", { name: handle })).toBeVisible();
    await expect(page.getByText(FORBIDDEN_TEXT)).toHaveCount(0);
  };

  await signIn(viewer.user);
  await page.goto(`/app/spynet/citizen/${target.entity.id}`);

  await expect(
    page.getByRole("heading", { level: 1, name: "zielperson" }),
  ).toBeVisible();

  const tabs = [
    { label: "Übersicht", path: "" },
    { label: "Notizen", path: "/notes" },
    { label: "Rollen", path: "/roles" },
    ...GATED_CITIZEN_TABS,
  ];
  for (const tab of tabs) await expect(tabLink(tab)).toBeVisible();
  for (const tab of tabs.slice(1))
    await openTab(target.entity.id, "zielperson", tab);

  await switchUser(restrictedViewer.user);
  await page.goto(`/app/spynet/citizen/${target.entity.id}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "zielperson" }),
  ).toBeVisible();
  for (const tab of GATED_CITIZEN_TABS) {
    const tabPath = `/app/spynet/citizen/${target.entity.id}${tab.path}`;
    await expect(page.locator(`a[href="${tabPath}"]`)).toHaveCount(0);
  }
  for (const tab of GATED_CITIZEN_TABS) {
    await page.goto(`/app/spynet/citizen/${target.entity.id}${tab.path}`);
    await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
  }

  await page.goto(`/app/spynet/citizen/${restrictedViewer.entity.id}`);
  for (const tab of GATED_CITIZEN_TABS.filter(({ label }) =>
    ["SILC", "Strafpunkte"].includes(label),
  ))
    await openTab(restrictedViewer.entity.id, "spynet-anwaerter", tab);
});

test('the notes tab shows a note only to a reader of its classification level and confirmation status, only "Redacted" to a redacted reader, and no tab to a viewer without a note permission', async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const noteType = await prisma.noteType.create({
    data: { name: "Beobachtung" },
  });
  const secret = await prisma.classificationLevel.create({
    data: { name: "Geheim" },
  });
  const topSecret = await prisma.classificationLevel.create({
    data: { name: "Streng geheim" },
  });

  const secretAttributes = `noteTypeId=${noteType.id};classificationLevelId=${secret.id}`;
  const reader = await createCitizen(prisma, {
    handle: "notiz-leser",
    permissionStrings: ["citizen;read", `note;read;${secretAttributes}`],
  });
  const redactedReader = await createCitizen(prisma, {
    handle: "teilinformierter",
    permissionStrings: [
      "citizen;read",
      `note;readRedacted;${secretAttributes};alsoUnconfirmed=true`,
    ],
  });
  const outsider = await createCitizen(prisma, {
    handle: "unbedarfter",
    permissionStrings: ["citizen;read"],
  });
  const target = await createCitizen(prisma, { handle: "zielperson" });

  const readableContent = "Wurde bei Port Olisar gesichtet.";
  const unconfirmedContent = "Soll Schmuggelware an Bord haben.";
  const topSecretContent = "Arbeitet für die Gegenseite.";
  const note = (
    content: string,
    classificationLevelId: string,
    confirmed: ConfirmationStatus | null,
  ) => ({
    citizenId: target.entity.id,
    type: "note",
    content,
    noteTypeId: noteType.id,
    classificationLevelId,
    confirmed,
    confirmedAt: confirmed ? new Date() : null,
  });
  await prisma.citizenLog.createMany({
    data: [
      note(readableContent, secret.id, ConfirmationStatus.CONFIRMED),
      note(unconfirmedContent, secret.id, null),
      note(topSecretContent, topSecret.id, ConfirmationStatus.CONFIRMED),
    ],
  });
  const notesPath = `/app/spynet/citizen/${target.entity.id}/notes`;
  const notePanel = page.getByRole("tabpanel", { name: "Beobachtung" });

  await signIn(reader.user);
  await page.goto(notesPath);
  await expect(notePanel.getByText(readableContent)).toBeVisible();
  for (const content of [unconfirmedContent, topSecretContent])
    await expect(page.getByText(content)).toHaveCount(0);
  await expect(notePanel.getByText("Redacted", { exact: true })).toHaveCount(0);

  await switchUser(redactedReader.user);
  await page.goto(notesPath);
  /** The two notes of the level "Geheim", not the note of "Streng geheim" */
  await expect(notePanel.getByText("Redacted", { exact: true })).toHaveCount(2);
  for (const content of [readableContent, unconfirmedContent, topSecretContent])
    await expect(page.getByText(content)).toHaveCount(0);

  await switchUser(outsider.user);
  await page.goto(notesPath);
  await expect(page.getByRole("heading", { name: "zielperson" })).toBeVisible();
  await expect(page.getByText(readableContent)).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Beobachtung" })).toHaveCount(0);
});

test("a note shows an organization mention as a link to the organization", async ({
  page,
  prisma,
  signIn,
}) => {
  const noteType = await prisma.noteType.create({
    data: { name: "Beobachtung" },
  });
  const classificationLevel = await prisma.classificationLevel.create({
    data: { name: "Geheim" },
  });
  const reader = await createCitizen(prisma, {
    handle: "notiz-leser",
    permissionStrings: [
      "citizen;read",
      `note;read;noteTypeId=${noteType.id};classificationLevelId=${classificationLevel.id}`,
    ],
  });
  const target = await createCitizen(prisma, { handle: "zielperson" });
  const organization = await prisma.organization.create({
    data: { name: "Testorganisation", spectrumId: "T3STORG" },
  });
  await prisma.citizenLog.create({
    data: {
      citizenId: target.entity.id,
      type: "note",
      content: "Fliegt für @org:T3STORG.",
      noteTypeId: noteType.id,
      classificationLevelId: classificationLevel.id,
      confirmed: ConfirmationStatus.CONFIRMED,
      confirmedAt: new Date(),
    },
  });

  await signIn(reader.user);
  await page.goto(`/app/spynet/citizen/${target.entity.id}/notes`);

  await expect(
    page.getByRole("link", { name: "Testorganisation" }),
  ).toHaveAttribute("href", `/app/spynet/organization/${organization.id}`);
  await expect(page.getByText("@org:T3STORG")).toHaveCount(0);
});

interface SettingsRecordScenario {
  readonly tileHeading: string;
  readonly createdName: string;
  readonly updatedName: string;
  readonly deletedAuditEventType: string;
  readonly deletedLogMessage: string;
  readonly countRecords: (prisma: PrismaClient) => Promise<number>;
}

const exerciseSettingsRecordCrud = async (
  page: Page,
  prisma: PrismaClient,
  scenario: SettingsRecordScenario,
) => {
  const tile = sectionByHeading(page, scenario.tileHeading);
  await expect(tile).toBeVisible();

  const createModal = modal(page, "Hinzufügen");
  await clickUntilVisible(
    tile.getByRole("button", { name: "Hinzufügen" }),
    createModal,
  );
  await createModal.getByLabel("Name").fill(scenario.createdName);
  await createModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Erfolgreich hinzugefügt")).toBeVisible();
  await expect(tile.getByText(scenario.createdName)).toBeVisible();

  const actionsTrigger = (record: string) =>
    tile
      .getByRole("listitem")
      .filter({ hasText: record })
      .getByRole("button", { name: "Aktionen" });
  /** The close of a modal also closes the row menu that opened it */
  const openRowAction = async (
    record: string,
    actionLabel: string,
    reaction: Locator,
  ) => {
    const actionButton = page.getByRole("button", { name: actionLabel });
    await expect(actionButton).toHaveCount(0);

    await clickUntilVisible(actionsTrigger(record), actionButton);
    await actionButton.click();
    await expect(reaction).toBeVisible();
  };

  const updateModal = modal(page, "Bearbeiten");
  await openRowAction(scenario.createdName, "Bearbeiten", updateModal);
  await updateModal.getByLabel("Name").fill(scenario.updatedName);
  await updateModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Erfolgreich bearbeitet")).toBeVisible();
  await expect(tile.getByText(scenario.updatedName)).toBeVisible();

  await openRowAction(
    scenario.updatedName,
    "Löschen",
    page.getByRole("alertdialog"),
  );
  await expect(page.getByText("Eintrag löschen?")).toBeVisible();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Löschen" })
    .click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(tile.getByText(scenario.updatedName)).toHaveCount(0);

  expect(await scenario.countRecords(prisma)).toBe(0);
  await expect
    .poll(() =>
      prisma.auditEvent.findFirst({
        where: { type: scenario.deletedAuditEventType },
      }),
    )
    .not.toBeNull();

  await page.goto("/app/system-log");
  await expect(
    page.locator("#main-content").getByText(scenario.deletedLogMessage),
  ).toBeVisible();
};

const SETTINGS_ADMIN_PERMISSIONS = [
  "noteType;manage",
  "classificationLevel;manage",
  "systemLog;read",
];

const SETTINGS_RECORD_SCENARIOS: SettingsRecordScenario[] = [
  {
    tileHeading: "Notizarten",
    createdName: "Verdacht",
    updatedName: "Verdachtsfall",
    deletedAuditEventType: "NOTE_TYPE_DELETED",
    deletedLogMessage: 'Note type deleted: "Verdachtsfall"',
    countRecords: (prismaClient) => prismaClient.noteType.count(),
  },
  {
    tileHeading: "Geheimhaltungsstufen",
    createdName: "Vertraulich",
    updatedName: "Streng vertraulich",
    deletedAuditEventType: "CLASSIFICATION_LEVEL_DELETED",
    deletedLogMessage: 'Classification level deleted: "Streng vertraulich"',
    countRecords: (prismaClient) => prismaClient.classificationLevel.count(),
  },
];

test("an admin adds, renames and deletes a note type and a classification level, and the system log names each deletion", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "spynet-admin",
    permissionStrings: SETTINGS_ADMIN_PERMISSIONS,
  });

  await signIn(admin.user);
  await page.goto("/app/spynet/settings");
  await waitForAppShellHydration(page);

  for (const scenario of SETTINGS_RECORD_SCENARIOS) {
    await page.goto("/app/spynet/settings");
    await exerciseSettingsRecordCrud(page, prisma, scenario);
  }
});

test("deleting a settings record that a different user deleted shows the error and the current list", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "spynet-admin",
    permissionStrings: SETTINGS_ADMIN_PERMISSIONS,
  });
  const noteType = await prisma.noteType.create({
    data: { name: "Doppelt gelöscht" },
  });

  await signIn(admin.user);
  await page.goto("/app/spynet/settings");
  const tile = sectionByHeading(page, "Notizarten");
  await expect(tile.getByText("Doppelt gelöscht")).toBeVisible();

  await prisma.noteType.delete({ where: { id: noteType.id } });

  const deleteButton = page.getByRole("button", { name: "Löschen" });
  await clickUntilVisible(
    tile
      .getByRole("listitem")
      .filter({ hasText: "Doppelt gelöscht" })
      .getByRole("button", { name: "Aktionen" }),
    deleteButton,
  );
  await deleteButton.click();
  const deleteDialog = page.getByRole("alertdialog");
  await expect(deleteDialog).toBeVisible();
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();

  await expect(page.getByText(RESOURCE_NOT_FOUND_TEXT)).toBeVisible();
  await expect(tile.getByText("Keine Notizarten vorhanden")).toBeVisible();
  expect(
    await prisma.auditEvent.count({ where: { type: "NOTE_TYPE_DELETED" } }),
  ).toBe(0);
});

const nextPageButton = (page: Page) =>
  page.getByRole("button", { name: "Weiter", exact: true });

const previousPageButton = (page: Page) =>
  page.getByRole("button", { name: "Zurück", exact: true });

test("the citizen table sends no Discord ID and no TeamSpeak ID to a viewer without the permissions to read them", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "tabellen-leser",
    permissionStrings: ["citizen;read", "spynetCitizen;read"],
  });
  await prisma.citizen.create({
    data: {
      handle: "verdeckter",
      discordId: "verdeckte-discord-id",
      teamspeakId: "verdeckte-teamspeak-id",
    },
  });

  await signIn(viewer.user);

  /** The HTML of the page also holds the props of the client components */
  const response = await page.request.get("/app/spynet/citizen");
  expect(response.ok()).toBe(true);
  const html = await response.text();
  expect(html.includes("verdeckter"), "the HTML has the handle").toBe(true);
  for (const hiddenValue of ["verdeckte-discord-id", "verdeckte-teamspeak-id"])
    expect(html.includes(hiddenValue), `the HTML has ${hiddenValue}`).toBe(
      false,
    );
});

test("the citizen page sends no Discord ID, no TeamSpeak ID, no login and no roles to a viewer without the permissions to read them", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const reader = await createCitizen(prisma, {
    handle: "profil-leser",
    permissionStrings: ["citizen;read"],
  });
  const deleter = await createCitizen(prisma, {
    handle: "profil-loescher",
    permissionStrings: ["citizen;read", "citizen;delete"],
  });
  const target = await createCitizen(prisma, { handle: "verdeckter" });
  const teamspeakId = "verdeckte-teamspeak-id";
  await prisma.citizen.update({
    where: { id: target.entity.id },
    data: { teamspeakId },
  });
  const hiddenValues = {
    "the Discord ID": target.entity.discordId!,
    "the TeamSpeak ID": teamspeakId,
    "the login": target.user.id,
    "the role": target.role.id,
  };

  /**
   * The HTML of the page also holds the props of the client components: the
   * history buttons, and the delete button only with the permission to delete
   */
  const expectNoHiddenValues = async (clientComponentText: string) => {
    const response = await page.request.get(
      `/app/spynet/citizen/${target.entity.id}`,
    );
    expect(response.ok()).toBe(true);
    const html = await response.text();
    expect(
      html.includes(clientComponentText),
      `the HTML has "${clientComponentText}"`,
    ).toBe(true);
    for (const [name, value] of Object.entries(hiddenValues))
      expect(html.includes(value), `the HTML has ${name}`).toBe(false);
  };

  await signIn(reader.user);
  await expectNoHiddenValues("Handle History");

  await switchUser(deleter.user);
  await expectNoHiddenValues("Danger Zone");
});

const citizenTableRows = (page: Page) =>
  page.locator("tbody tr").filter({ visible: true });

test("the citizen table ignores the filters by an unknown Discord ID or TeamSpeak ID without the permissions to read them", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  /** The fixture gives each of them a Discord ID and no TeamSpeak ID */
  const viewer = await createCitizen(prisma, {
    handle: "filter-leser",
    permissionStrings: ["citizen;read", "spynetCitizen;read"],
  });
  const permittedViewer = await createCitizen(prisma, {
    handle: "filter-pruefer",
    permissionStrings: [
      "citizen;read",
      "spynetCitizen;read",
      "discord-id;read",
      "teamspeak-id;read",
    ],
  });
  await prisma.citizen.createMany({
    data: [
      { handle: "mit-discord-id", discordId: "bekannte-discord-id" },
      { handle: "mit-teamspeak-id", teamspeakId: "bekannte-teamspeak-id" },
    ],
  });
  const rows = citizenTableRows(page);
  const expectRows = async (filter: string, handles: readonly string[]) => {
    await page.goto(`/app/spynet/citizen?unknown=${filter}`);
    await expect(rows).toHaveCount(handles.length);
    for (const handle of handles)
      await expect(rows.filter({ hasText: handle })).toHaveCount(1);
  };

  await signIn(viewer.user);
  const allHandles = [
    "filter-leser",
    "filter-pruefer",
    "mit-discord-id",
    "mit-teamspeak-id",
  ];
  await expectRows("discord_id", allHandles);
  await expectRows("teamspeak_id", allHandles);

  await switchUser(permittedViewer.user);
  await expectRows("discord_id", ["mit-teamspeak-id"]);
  await expectRows("teamspeak_id", [
    "filter-leser",
    "filter-pruefer",
    "mit-discord-id",
  ]);
});

test("the citizen table shows the first page for a cursor of no citizen, sorts by the sort filter and keeps the sort on the other pages", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "tabellen-sortierer",
    permissionStrings: ["citizen;read", "spynetCitizen;read"],
  });

  /**
   * "bewohner-01" is the newest of them, "bewohner-51" the oldest. With the
   * viewer, the table has 52 rows: two on the second page.
   */
  const now = Date.now();
  await prisma.citizen.createMany({
    data: Array.from({ length: 51 }, (unused, index) => ({
      handle: `bewohner-${String(index + 1).padStart(2, "0")}`,
      createdById: viewer.entity.id,
      createdAt: new Date(now - (index + 1) * ONE_MINUTE_MS),
    })),
  });
  const rows = citizenTableRows(page);

  await signIn(viewer.user);
  await page.goto("/app/spynet/citizen?cursor=geloeschter-citizen");
  await expect(rows).toHaveCount(50);
  await expect(rows.first()).toContainText("tabellen-sortierer");
  await expect(rows.nth(1)).toContainText("bewohner-01");
  await expect(nextPageButton(page)).toBeEnabled();
  await expect(previousPageButton(page)).toBeDisabled();
  await expect(page.getByRole("combobox", { name: "Sortierung" })).toHaveValue(
    "Erstellt am ↓",
  );

  await pickFilterOption(page, "Sortierung", "Handle A - Z");
  await expect(page).toHaveURL(/\/app\/spynet\/citizen\?sort=handle-asc$/);
  await expect(rows.first()).toContainText("bewohner-01");

  await clickUntilUrl(page, nextPageButton(page), /cursor=/);
  await expect(page).toHaveURL(/sort=handle-asc/);
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("bewohner-51");

  await clickUntilUrl(page, previousPageButton(page), /direction=prev/);
  await expect(rows).toHaveCount(50);
  await expect(rows.first()).toContainText("bewohner-01");

  await pickFilterOption(page, "Sortierung", "Handle Z - A");
  await expect(page).toHaveURL(/\/app\/spynet\/citizen\?sort=handle-desc$/);
  await expect(previousPageButton(page)).toBeDisabled();
  await expect(rows.first()).toContainText("tabellen-sortierer");
  await expect(rows.nth(1)).toContainText("bewohner-51");

  await pickFilterOption(page, "Sortierung", "Erstellt am ↓");
  await expect(page).toHaveURL(/\/app\/spynet\/citizen$/);
  await expect(rows.nth(1)).toContainText("bewohner-01");
});

test("the citizen table uses the default sort for a sort by the last-seen time without the permission to read it", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "tabellen-leser",
    permissionStrings: ["citizen;read", "spynetCitizen;read"],
  });
  /**
   * The newest citizen comes last into the database, and the citizen that
   * was seen last is the oldest. Thus the default sort (newest first), the
   * order of the database and a sort by the last-seen time each start with
   * a different citizen.
   */
  const createdAt = viewer.entity.createdAt.getTime();
  const lastSeenUser = await prisma.user.create({
    data: {
      name: "zuletzt-gesehen",
      lastSeenAt: new Date(createdAt + ONE_MINUTE_MS),
    },
  });
  await prisma.citizen.create({
    data: {
      handle: "zuletzt-gesehen",
      userId: lastSeenUser.id,
      createdAt: new Date(createdAt - ONE_MINUTE_MS),
    },
  });
  await prisma.citizen.create({
    data: {
      handle: "neuester",
      createdAt: new Date(createdAt + ONE_MINUTE_MS),
    },
  });
  const rows = citizenTableRows(page);

  await signIn(viewer.user);

  for (const sort of ["last-seen-at-asc", "last-seen-at-desc"]) {
    await page.goto(`/app/spynet/citizen?sort=${sort}`);
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText("neuester");
    await expect(rows.nth(1)).toContainText("tabellen-leser");
    await expect(rows.nth(2)).toContainText("zuletzt-gesehen");
  }
});

test("the citizen table combines its filters, and a removed role goes back to the first page", async ({
  page,
  prisma,
  signIn,
}) => {
  const miningRole = await createRole(prisma, { name: "Bergbau" });
  const viewer = await createCitizen(prisma, {
    handle: "lesezeichen-leser",
    permissionStrings: [
      "citizen;read",
      "spynetCitizen;read",
      `otherRole;read;roleId=${miningRole.id}`,
    ],
  });
  const unnamedWithRole = await prisma.citizen.create({
    data: { spectrumId: "OHNE-HANDLE-MIT-ROLLE" },
  });
  await assignRole(prisma, unnamedWithRole, miningRole);
  await prisma.citizen.create({
    data: { spectrumId: "OHNE-HANDLE-OHNE-ROLLE" },
  });
  const namedWithRole = await prisma.citizen.create({
    data: { handle: "mit-handle-und-rolle" },
  });
  await assignRole(prisma, namedWithRole, miningRole);
  const rows = citizenTableRows(page);

  await signIn(viewer.user);

  await page.goto(`/app/spynet/citizen?unknown=handle&role=${miningRole.id}`);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("OHNE-HANDLE-MIT-ROLLE");

  await page.goto(
    `/app/spynet/citizen?unknown=handle&role=${miningRole.id}&cursor=${unnamedWithRole.id}`,
  );
  await expect(rows).toHaveCount(0);
  await clickUntilUrl(
    page,
    rolePickerChips(page).filter({ hasText: "Bergbau" }),
    /\/app\/spynet\/citizen\?unknown=handle$/,
  );
  await expect(rows).toHaveCount(2);
});

test("the role filter of the citizen table applies when its popover closes, and a removal applies at once", async ({
  page,
  prisma,
  signIn,
}) => {
  const miningRole = await createRole(prisma, { name: "Bergbau" });
  const tradeRole = await createRole(prisma, { name: "Handel" });
  const combatRole = await createRole(prisma, { name: "Kampf" });
  const viewer = await createCitizen(prisma, {
    handle: "rollen-filterer",
    permissionStrings: [
      "citizen;read",
      "spynetCitizen;read",
      `otherRole;read;roleId=${miningRole.id}`,
      `otherRole;read;roleId=${tradeRole.id}`,
      `otherRole;read;roleId=${combatRole.id}`,
    ],
  });
  for (const [handle, role] of [
    ["bergmann", miningRole],
    ["haendlerin", tradeRole],
    ["kaempfer", combatRole],
  ] as const) {
    const citizen = await prisma.citizen.create({ data: { handle } });
    await assignRole(prisma, citizen, role);
  }
  const rows = citizenTableRows(page);

  await signIn(viewer.user);
  await page.goto("/app/spynet/citizen");
  await expect(rows).toHaveCount(4);

  const popover = await openRolePicker(
    page.getByRole("button", { name: "Rolle auswählen" }),
  );
  await rolePickerOption(popover, "Bergbau").click();
  await rolePickerOption(popover, "Handel").click();
  await expect(rolePickerOption(popover, "Handel")).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page).toHaveURL(/\/app\/spynet\/citizen$/);
  await expect(rows).toHaveCount(4);

  await page
    .locator("section")
    .filter({ has: page.getByRole("table") })
    .last()
    .click({ position: { x: 8, y: 8 } });
  await expect(popover).not.toBeVisible();
  await expect(page).toHaveURL(
    new RegExp(`\\?role=${miningRole.id},${tradeRole.id}$`),
  );
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "kaempfer" })).toHaveCount(0);

  await rolePickerChips(page).filter({ hasText: "Handel" }).click();
  await expect(page).toHaveURL(new RegExp(`\\?role=${miningRole.id}$`));
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("bergmann");
});
