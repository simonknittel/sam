import type { Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  EventDiscordPublishTarget,
  EventVisibility,
} from "@sam-monorepo/database/client";
import { expectAuditEvents } from "../fixtures/audit";
import {
  AccessLevel,
  assignRole,
  BriefingAudienceKind,
  createAppEvent,
  createCitizen,
  createEventBriefingPage,
  createEventTemplate,
  createRole,
  futureEvent,
  ONE_DAY_MS,
  ONE_HOUR_MS,
  roleGrant,
  updateBriefingPageAudiences,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  DELETED_TEXT,
  fillUntilValue,
  formSection,
  modal,
  NOT_FOUND_TEXT,
  openFormSection,
  pickFromSearch,
  pickRoles,
  rolePickerChips,
  SAVED_TEXT,
  sectionByHeading,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

/**
 * Sharing additionally needs the roles to be visible in the access editor
 * and the citizens in the ownership picker.
 */
const OWNER_PERMISSIONS = [
  "event;read",
  "event;create",
  "eventTemplateShare;manage",
  "otherRole;read;roleId=*",
  "citizen;read",
];

const createOwner = (prisma: PrismaClient, handle = "owner") =>
  createCitizen(prisma, { handle, permissionStrings: OWNER_PERMISSIONS });

/** The citizen of the owner grant of a template */
const findTemplateOwnerId = async (prisma: PrismaClient, templateId: string) =>
  (
    await prisma.accessGrant.findFirst({
      where: { eventTemplateId: templateId, level: AccessGrantLevel.owner },
      select: { granteeCitizenId: true },
    })
  )?.granteeCitizenId ?? null;

/** The positions of the grants of a briefing page */
const findPositionGranteeIds = async (prisma: PrismaClient, pageId: string) =>
  (
    await prisma.accessGrant.findMany({
      where: { wikiPageId: pageId, granteePositionId: { not: null } },
      select: { granteePositionId: true },
    })
  ).map(({ granteePositionId }) => granteePositionId);

test("an owner creates a template, edits it, deletes it and restores it", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  await signIn(owner.user);

  await page.goto("/app/events/templates");

  await clickUntilVisible(
    page.getByRole("button", { name: "Anlegen" }),
    modal(page, "Neue Event-Vorlage"),
  );

  const createDialog = modal(page, "Neue Event-Vorlage");
  await createDialog.getByLabel("Name").fill("Wöchentliche Patrouille");
  await createDialog
    .getByLabel("Kurzbeschreibung")
    .fill("Standardablauf der Patrouille");
  await createDialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();
  const template = await prisma.eventTemplate.findFirstOrThrow();
  expect(await findTemplateOwnerId(prisma, template.id)).toBe(owner.entity.id);
  await expect(page).toHaveURL(new RegExp(`/templates/${template.id}$`));

  const rootPage = await prisma.wikiPage.findFirstOrThrow({
    where: { templateId: template.id },
  });
  expect(rootPage.title).toBe("BRIEFING");

  await page.getByLabel("Name").fill("Patrouille");
  await sectionByHeading(page, "Stammdaten")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() =>
      prisma.eventTemplate.findUniqueOrThrow({ where: { id: template.id } }),
    )
    .toMatchObject({ name: "Patrouille" });

  await toggleLabel(page, /^Teilnahmeanfragen$/).click();
  await sectionByHeading(page, "Teilnahme")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect
    .poll(() =>
      prisma.eventTemplate.findUniqueOrThrow({ where: { id: template.id } }),
    )
    .toMatchObject({
      name: "Patrouille",
      participationEnabled: true,
      applicationRequired: true,
    });

  const deleteDialog = page.getByRole("alertdialog", {
    name: "Vorlage löschen?",
  });
  await clickUntilVisible(
    page.getByRole("button", { name: "Löschen" }),
    deleteDialog,
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();

  await page.goto("/app/events/templates");
  /** The empty state proves the list rendered before its absence is judged */
  await expect(page.getByText("Noch keine Event-Vorlagen.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Patrouille" })).toBeHidden();

  await page.goto("/app/events/templates?status=deleted");
  await expect(page.getByRole("link", { name: "Patrouille" })).toBeVisible();

  const restoreDialog = page.getByRole("alertdialog", {
    name: "Vorlage wiederherstellen?",
  });
  await clickUntilVisible(
    page.getByRole("button", { name: "Wiederherstellen" }),
    restoreDialog,
  );
  await restoreDialog.getByRole("button", { name: "Wiederherstellen" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await page.goto("/app/events/templates");
  await expect(page.getByRole("link", { name: "Patrouille" })).toBeVisible();

  await expectAuditEvents(prisma, [
    "EVENT_TEMPLATE_CREATED",
    "EVENT_TEMPLATE_UPDATED_V3",
    "EVENT_TEMPLATE_DELETED",
    "EVENT_TEMPLATE_RESTORED",
  ]);
});

test("saving a template that a different user deleted shows the error and the deleted template", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const manager = await createCitizen(prisma, {
    handle: "vorlagen-verwalter",
    permissionStrings: ["event;read", "event;manage"],
  });
  const { template } = await createEventTemplate(prisma, {
    name: "Patrouille",
    ownerId: owner.entity.id,
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}`);
  await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();
  await waitForAppShellHydration(page);

  await prisma.eventTemplate.update({
    where: { id: template.id },
    data: { deletedAt: new Date(), deletedById: manager.entity.id },
  });

  await page.getByLabel("Name").fill("Patrouille Neu");
  await sectionByHeading(page, "Stammdaten")
    .getByRole("button", { name: "Speichern" })
    .click();

  await expect(page.getByText("Die Vorlage ist gelöscht.")).toBeVisible();
  await expect(page.getByText("Diese Vorlage wurde gelöscht.")).toBeVisible();
  // Exact: the star of the template ("Als Favorit speichern") stays
  await expect(
    page.getByRole("button", { name: "Speichern", exact: true }),
  ).toHaveCount(0);

  const unchangedTemplate = await prisma.eventTemplate.findUniqueOrThrow({
    where: { id: template.id },
  });
  expect(unchangedTemplate.name).toBe("Patrouille");
});

test("a template is invisible to everyone it is not shared with", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const { template } = await createEventTemplate(prisma, {
    name: "Geheime Vorlage",
    ownerId: owner.entity.id,
  });

  const stranger = await createCitizen(prisma, {
    handle: "stranger",
    permissionStrings: ["event;read", "event;create"],
  });
  await signIn(stranger.user);

  await page.goto("/app/events/templates");
  await expect(page.getByText("Noch keine Event-Vorlagen.")).toBeVisible();

  await page.goto(`/app/events/templates/${template.id}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(page.getByRole("link", { name: "Aufstellung" })).toHaveCount(0);
});

/**
 * 404 and not 403: the absence of the sharing route must not be a hint that
 * there is something to find.
 */
const expectSharingAndDeletingStayWithTheOwner = async (
  page: Page,
  templateId: string,
) => {
  await page.goto(`/app/events/templates/${templateId}`);
  /** Every tier gets this tab, so it anchors the two that are absent */
  await expect(page.getByRole("link", { name: "Aufstellung" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Freigabe" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Danger Zone" })).toBeHidden();

  await page.goto(`/app/events/templates/${templateId}/sharing`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(page.getByRole("link", { name: "Aufstellung" })).toBeVisible();
};

test("a share lets a role use the template, and only an edit share change it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createOwner(prisma);
  const reader = await createCitizen(prisma, {
    handle: "reader",
    permissionStrings: ["event;read", "event;create"],
  });
  const editor = await createCitizen(prisma, {
    handle: "editor",
    permissionStrings: ["event;read", "event;create"],
  });
  const readRole = await createRole(prisma, { name: "Patrouillen-Team" });
  const editRole = await createRole(prisma, { name: "Redaktion" });
  await assignRole(prisma, reader.entity, readRole);
  await assignRole(prisma, editor.entity, editRole);

  const { template } = await createEventTemplate(prisma, {
    name: "Geteilte Vorlage",
    ownerId: owner.entity.id,
    grants: [
      roleGrant(readRole.id, AccessLevel.View),
      roleGrant(editRole.id, AccessLevel.Edit),
    ],
    positionNames: ["Pilot"],
  });

  await signIn(reader.user);
  await page.goto(`/app/events/templates/${template.id}`);

  await expect(
    page.getByText("Du kannst diese Vorlage verwenden, aber nicht bearbeiten."),
  ).toBeVisible();

  await page.goto(`/app/events/templates/${template.id}/lineup`);
  await expect(page.getByText("Pilot")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Posten hinzufügen" }),
  ).toBeHidden();

  await expectSharingAndDeletingStayWithTheOwner(page, template.id);

  await switchUser(editor.user);
  await page.goto(`/app/events/templates/${template.id}`);

  await fillUntilValue(page.getByLabel("Name"), "Von der Redaktion");
  await sectionByHeading(page, "Stammdaten")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() =>
      prisma.eventTemplate.findUniqueOrThrow({ where: { id: template.id } }),
    )
    .toMatchObject({ name: "Von der Redaktion" });

  await expectSharingAndDeletingStayWithTheOwner(page, template.id);
});

test("a share at Manage lets the members of a role change and delete the template, but not share it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createOwner(prisma);
  const member = await createCitizen(prisma, {
    handle: "vorlagen-mitglied",
    permissionStrings: ["event;read", "event;create"],
  });
  const managerRole = await createRole(prisma, { name: "Vorlagenpflege" });
  await assignRole(prisma, member.entity, managerRole);
  const { template } = await createEventTemplate(prisma, {
    name: "Gemeinsame Vorlage",
    ownerId: owner.entity.id,
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}/sharing`);
  await waitForAppShellHydration(page);
  await pickRoles(page.getByRole("button", { name: "Rolle auswählen" }), [
    managerRole.name,
  ]);
  await page
    .getByRole("combobox", { name: "Zugriff" })
    .selectOption({ label: "Verwalten" });
  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() =>
      prisma.accessGrant.findMany({
        where: {
          eventTemplateId: template.id,
          level: { not: AccessGrantLevel.owner },
        },
        select: { granteeRoleId: true, level: true },
      }),
    )
    .toEqual([
      { granteeRoleId: managerRole.id, level: AccessGrantLevel.manage },
    ]);

  await switchUser(member.user);
  await page.goto(`/app/events/templates/${template.id}`);
  await fillUntilValue(page.getByLabel("Name"), "Gepflegte Vorlage");
  await sectionByHeading(page, "Stammdaten")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() =>
      prisma.eventTemplate.findUniqueOrThrow({ where: { id: template.id } }),
    )
    .toMatchObject({ name: "Gepflegte Vorlage" });
  await expect(
    page.getByRole("heading", { name: "Danger Zone" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Freigabe" })).toBeHidden();

  await page.goto(`/app/events/templates/${template.id}/sharing`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
});

test("transferring a template keeps its shares and drops the previous owner", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const successor = await createCitizen(prisma, {
    handle: "successor",
    permissionStrings: ["event;read", "event;create"],
  });
  const sharedRole = await createRole(prisma, { name: "Staffel" });

  const { template } = await createEventTemplate(prisma, {
    name: "Übergabe",
    ownerId: owner.entity.id,
    grants: [roleGrant(sharedRole.id, AccessLevel.View)],
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}/sharing`);

  const transferDialog = modal(page, "Besitz übertragen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Besitz übertragen" }),
    transferDialog,
  );

  await pickFromSearch(
    page,
    transferDialog.getByRole("combobox", { name: "Citizen" }),
    "successor",
  );
  await transferDialog.getByRole("button", { name: "Übertragen" }).click();

  await expect
    .poll(() => findTemplateOwnerId(prisma, template.id))
    .toBe(successor.entity.id);

  expect(
    await prisma.accessGrant.count({
      where: {
        eventTemplateId: template.id,
        level: { not: AccessGrantLevel.owner },
      },
    }),
  ).toBe(1);

  await page.goto(`/app/events/templates/${template.id}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
});

test("duplicating copies the content but not the shares", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const sharedRole = await createRole(prisma, { name: "Geteilt-mit" });

  const { template } = await createEventTemplate(prisma, {
    name: "Original",
    ownerId: owner.entity.id,
    description: "Beschreibung des Originals",
    grants: [roleGrant(sharedRole.id, AccessLevel.Edit)],
    positionNames: ["Pilot", "Schütze"],
    briefingPageTitles: ["Anflug"],
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}`);

  await clickUntilVisible(
    page.getByRole("button", { name: "Duplizieren" }),
    modal(page, "Vorlage duplizieren"),
  );
  const duplicateDialog = modal(page, "Vorlage duplizieren");
  await expect(duplicateDialog.getByLabel("Name")).toHaveValue(
    "Original (Kopie)",
  );
  await duplicateDialog.getByRole("button", { name: "Duplizieren" }).click();

  await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();

  const copy = await prisma.eventTemplate.findFirstOrThrow({
    where: { name: "Original (Kopie)" },
    include: {
      accessGrants: { where: { level: { not: AccessGrantLevel.owner } } },
      positions: true,
      wikiPages: true,
    },
  });
  expect(copy.description).toBe("Beschreibung des Originals");
  expect(await findTemplateOwnerId(prisma, copy.id)).toBe(owner.entity.id);
  /** Handing a copy out again is the duplicator's decision */
  expect(copy.accessGrants).toHaveLength(0);
  expect(copy.positions.map((position) => position.name).toSorted()).toEqual([
    "Pilot",
    "Schütze",
  ]);
  expect(copy.wikiPages.map((wikiPage) => wikiPage.title).toSorted()).toEqual([
    "Anflug",
    "BRIEFING",
  ]);
  expect(
    await prisma.accessGrant.count({
      where: {
        eventTemplateId: template.id,
        level: { not: AccessGrantLevel.owner },
      },
    }),
  ).toBe(1);
});

test("`event;manage` manages a foreign personal template", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const { template } = await createEventTemplate(prisma, {
    name: "Fremde Vorlage",
    ownerId: owner.entity.id,
  });

  const manager = await createCitizen(prisma, {
    handle: "eventmanager",
    permissionStrings: [
      "event;read",
      "event;manage",
      "otherRole;read;roleId=*",
    ],
  });
  await signIn(manager.user);

  await page.goto("/app/events/templates");
  await expect(
    page.getByRole("link", { name: "Fremde Vorlage" }),
  ).toBeVisible();
  await expect(
    page.getByRole("columnheader", { name: "Besitzer" }),
  ).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "owner", exact: true }),
  ).toBeVisible();

  await page.goto(`/app/events/templates/${template.id}/sharing`);
  await expect(
    page.getByRole("button", { name: "Rolle auswählen" }),
  ).toBeVisible();
});

test("a share with a role that the viewer cannot see stays listed, and a save of a different change keeps it", async ({
  page,
  prisma,
  signIn,
}) => {
  const visibleRole = await createRole(prisma, { name: "Sichtbares Team" });
  const hiddenRole = await createRole(prisma, { name: "Verdecktes Team" });
  const owner = await createCitizen(prisma, {
    handle: "owner",
    permissionStrings: [
      ...OWNER_PERMISSIONS.filter(
        (permission) => !permission.startsWith("otherRole;read"),
      ),
      `otherRole;read;roleId=${visibleRole.id}`,
    ],
  });
  const { template } = await createEventTemplate(prisma, {
    name: "Vorlage mit verdeckter Freigabe",
    ownerId: owner.entity.id,
    grants: [roleGrant(hiddenRole.id, AccessLevel.Edit)],
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}/sharing`);
  await waitForAppShellHydration(page);

  await expect(page.getByText("Nicht sichtbare Rolle")).toBeVisible();
  await pickRoles(page.getByRole("button", { name: "Rolle auswählen" }), [
    visibleRole.name,
  ]);
  await expect(page.getByRole("combobox", { name: "Zugriff" })).toHaveCount(2);

  await page.getByRole("button", { name: "Speichern", exact: true }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  /** A save deletes and creates all rows, thus the hidden share must be in its request */
  await expect
    .poll(async () => {
      const grants = await prisma.accessGrant.findMany({
        where: {
          eventTemplateId: template.id,
          level: { not: AccessGrantLevel.owner },
        },
        select: { granteeRoleId: true, level: true },
      });
      return grants.toSorted((first, second) =>
        (first.granteeRoleId ?? "").localeCompare(second.granteeRoleId ?? ""),
      );
    })
    .toEqual(
      [
        { granteeRoleId: hiddenRole.id, level: AccessGrantLevel.edit },
        { granteeRoleId: visibleRole.id, level: AccessGrantLevel.view },
      ].toSorted((first, second) =>
        first.granteeRoleId.localeCompare(second.granteeRoleId),
      ),
    );
});

test("an event created from a template gets its lineup, briefing and prefill", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const { template, positions } = await createEventTemplate(prisma, {
    name: "Patrouille",
    ownerId: owner.entity.id,
    description: "Standardablauf",
    positionNames: ["Pilot"],
    briefingPageTitles: ["Anflug"],
  });

  const approachPage = await prisma.wikiPage.findFirstOrThrow({
    where: { templateId: template.id, title: "Anflug" },
  });
  await updateBriefingPageAudiences(prisma, approachPage.id, {
    view: BriefingAudienceKind.Position,
    positionId: positions[0]!.id,
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}`);

  await clickUntilVisible(
    page.getByRole("button", { name: "Verwenden" }),
    modal(page, "Neues Event"),
  );

  const createDialog = modal(page, "Neues Event");
  await expect(createDialog.getByLabel("Titel", { exact: true })).toHaveValue(
    "Patrouille",
  );
  await expect(createDialog.getByLabel("Kurzbeschreibung")).toHaveValue(
    "Standardablauf",
  );
  await fillUntilValue(
    createDialog.getByLabel("Titel", { exact: true }),
    "Patrouille am Freitag",
  );
  await fillUntilValue(createDialog.getByLabel("Start"), "2999-01-01T18:00");
  await fillUntilValue(createDialog.getByLabel("Ende"), "2999-01-01T20:00");
  await createDialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page).toHaveURL(/\/app\/events\/[^/]+$/);

  const event = await prisma.event.findFirstOrThrow({
    where: { name: "Patrouille am Freitag" },
    include: { positions: true, wikiPages: true },
  });
  expect(event.description).toBe("Standardablauf");
  expect(event.lineupEnabled).toBe(false);
  expect(event.positions.map((position) => position.name)).toEqual(["Pilot"]);
  expect(event.wikiPages.map((wikiPage) => wikiPage.title).toSorted()).toEqual([
    "Anflug",
    "BRIEFING",
  ]);

  const copiedPage = event.wikiPages.find(
    (wikiPage) => wikiPage.title === "Anflug",
  )!;
  expect(await findPositionGranteeIds(prisma, copiedPage.id)).toEqual([
    event.positions[0]!.id,
  ]);

  expect(await prisma.eventTemplate.count()).toBe(1);
  await expectAuditEvents(prisma, [
    "EVENT_CREATED_IN_APP",
    "EVENT_CREATED_FROM_TEMPLATE",
  ]);
});

test("an owner adds a position to the lineup of a template, and it belongs to no event", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const { template } = await createEventTemplate(prisma, {
    name: "Aufstellungsvorlage",
    ownerId: owner.entity.id,
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}/lineup`);

  await clickUntilVisible(
    page.getByRole("button", { name: "Posten hinzufügen" }).first(),
    modal(page, "Posten hinzufügen"),
  );
  const positionDialog = modal(page, "Posten hinzufügen");
  await positionDialog.getByLabel("Name").fill("Staffelführer");
  await positionDialog
    .getByRole("button", { name: "Speichern" })
    .first()
    .click();

  await expect
    .poll(async () =>
      prisma.eventPosition.count({ where: { templateId: template.id } }),
    )
    .toBe(1);
  const position = await prisma.eventPosition.findFirstOrThrow({
    where: { templateId: template.id },
  });
  expect(position.eventId).toBeNull();
  expect(position.citizenId).toBeNull();

  await expectAuditEvents(prisma, ["EVENT_TEMPLATE_POSITION_CREATED_V2"]);
});

test("the root page of a template briefing cannot be deleted, and a dead briefing link keeps the template navigation", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const { template } = await createEventTemplate(prisma, {
    name: "Briefingvorlage",
    ownerId: owner.entity.id,
    briefingPageTitles: ["Anflug"],
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}/briefing`);
  await expect(page.getByRole("heading", { name: "BRIEFING" })).toBeVisible();

  /**
   * Losing the root would take the whole briefing with it — including the
   * trash route, which lives under the same layout.
   */
  await expect(page.getByRole("button", { name: "Löschen" })).toBeHidden();

  /** A child page stays deletable, so the absence above is the lock */
  const child = await prisma.wikiPage.findFirstOrThrow({
    where: { templateId: template.id, title: "Anflug" },
  });
  await page.goto(
    `/app/events/templates/${template.id}/briefing/${child.id}/anflug`,
  );
  await expect(page.getByRole("button", { name: "Löschen" })).toBeVisible();

  await page.goto(
    `/app/events/templates/${template.id}/briefing/gibt-es-nicht`,
  );
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Seiten durchsuchen" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Aufstellung" })).toBeVisible();
});

test("a manager saves a past event as a template", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const pilot = await createCitizen(prisma, { handle: "pilot" });
  const visibilityRole = await createRole(prisma, { name: "Patrouillen-Team" });

  const event = await createAppEvent(prisma, {
    name: "Patrouille am Freitag",
    createdById: owner.entity.id,
    description: "Standardablauf",
    startTime: new Date(Date.now() - 2 * ONE_DAY_MS),
    endTime: new Date(Date.now() - 2 * ONE_DAY_MS + 2 * ONE_HOUR_MS),
    visibility: EventVisibility.RESTRICTED,
    visibilityRoleIds: [visibilityRole.id],
  });

  await prisma.event.update({
    where: { id: event.id },
    data: {
      discordPublishedId: "discord-scheduled-event",
      discordPublishedAt: new Date(),
      discordPublishedChannelId: "channel-123",
    },
  });

  const position = await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Pilot",
      order: 0,
      citizenId: pilot.entity.id,
    },
  });
  await prisma.eventPositionApplication.create({
    data: { positionId: position.id, citizenId: pilot.entity.id },
  });

  const rootPage = await prisma.wikiPage.findFirstOrThrow({
    where: { eventId: event.id },
  });
  await createEventBriefingPage(prisma, {
    eventId: event.id,
    parentId: rootPage.id,
    title: "Anflug",
    view: BriefingAudienceKind.Position,
    positionId: position.id,
  });

  await signIn(owner.user);
  await page.goto(`/app/events/${event.id}/settings`);

  await expect(page.getByText("Das Event ist bereits vorbei")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aktionen" })).toBeVisible();

  await clickUntilVisible(
    page.getByRole("button", { name: "Als Vorlage speichern" }),
    modal(page, "Event als Vorlage speichern"),
  );

  const dialog = modal(page, "Event als Vorlage speichern");
  await expect(dialog.getByLabel("Name")).toHaveValue("Patrouille am Freitag");
  await fillUntilValue(dialog.getByLabel("Name"), "Patrouille");
  await dialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();

  const template = await prisma.eventTemplate.findFirstOrThrow({
    include: { positions: true, wikiPages: true, visibilityRoles: true },
  });
  await expect(page).toHaveURL(new RegExp(`/templates/${template.id}$`));
  expect(template.name).toBe("Patrouille");
  expect(template.description).toBe("Standardablauf");
  expect(await findTemplateOwnerId(prisma, template.id)).toBe(owner.entity.id);
  expect(template.discordPublishTarget).toBe(EventDiscordPublishTarget.CHANNEL);
  expect(template.discordPublishChannelId).toBe("channel-123");
  expect(template.discordPublishLocation).toBeNull();

  expect(template.visibility).toBe(EventVisibility.RESTRICTED);
  expect(template.visibilityRoles.map((role) => role.roleId)).toEqual([
    visibilityRole.id,
  ]);

  expect(template.positions).toHaveLength(1);
  const copiedPosition = template.positions[0]!;
  expect(copiedPosition.name).toBe("Pilot");
  expect(copiedPosition.citizenId).toBeNull();
  expect(
    await prisma.eventPositionApplication.count({
      where: { positionId: copiedPosition.id },
    }),
  ).toBe(0);

  expect(
    template.wikiPages.map((wikiPage) => wikiPage.title).toSorted(),
  ).toEqual(["Anflug", "BRIEFING"]);
  const copiedPage = template.wikiPages.find(
    (wikiPage) => wikiPage.title === "Anflug",
  )!;
  expect(await findPositionGranteeIds(prisma, copiedPage.id)).toEqual([
    copiedPosition.id,
  ]);

  expect(
    await prisma.eventPosition.count({ where: { eventId: event.id } }),
  ).toBe(1);

  await expectAuditEvents(prisma, ["EVENT_TEMPLATE_CREATED_FROM_EVENT"]);
});

/**
 * Publishing with an empty location stores the event's own URL (see
 * `resolveDiscordPublishTarget`). Carried over verbatim, every event made
 * from the template would announce the old event's address on Discord.
 */
test("a template drops the source event's own URL from its Discord prefill", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  await signIn(owner.user);

  /**
   * Published through the app, so the location column holds whatever
   * `resolveDiscordPublishTarget` really stores — the test never has to
   * reconstruct the app's own base URL.
   */
  const saveAsTemplate = async (eventName: string, location?: string) => {
    const event = await createAppEvent(prisma, {
      name: eventName,
      createdById: owner.entity.id,
      ...futureEvent(),
    });

    await page.goto(`/app/events/${event.id}/settings`);
    await waitForAppShellHydration(page);
    // EXTERNAL is the default target, so only a location has to be typed.
    // By role, because "Ort" also names the "Externer Ort" radio.
    if (location)
      await fillUntilValue(
        page.getByRole("textbox", { name: "Ort" }),
        location,
      );
    await page
      .getByRole("button", { name: "Auf Discord veröffentlichen" })
      .click();
    await expect(
      page.getByText("Das Event wurde auf Discord veröffentlicht."),
    ).toBeVisible();

    await clickUntilVisible(
      page.getByRole("button", { name: "Als Vorlage speichern" }),
      modal(page, "Event als Vorlage speichern"),
    );
    await modal(page, "Event als Vorlage speichern")
      .getByRole("button", { name: "Speichern" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Stammdaten" }),
    ).toBeVisible();

    return prisma.eventTemplate.findFirstOrThrow({
      where: { name: eventName },
    });
  };

  const fromDefault = await saveAsTemplate("Treffpunkt SAM");
  expect(fromDefault.discordPublishTarget).toBe(
    EventDiscordPublishTarget.EXTERNAL,
  );
  /** NULL is how the template says "the created event's own URL" */
  expect(fromDefault.discordPublishLocation).toBeNull();

  const fromOwn = await saveAsTemplate(
    "Treffpunkt Port Olisar",
    "Port Olisar, Crusader",
  );
  expect(fromOwn.discordPublishTarget).toBe(EventDiscordPublishTarget.EXTERNAL);
  expect(fromOwn.discordPublishLocation).toBe("Port Olisar, Crusader");
});

test("a co-manager without event;create cannot save the event as a template", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  /**
   * Managing the event is not enough — creating events is the second half.
   * A co-manager holds the manage tier through the event itself, so unlike
   * `event;manage` it does not drag `event;create` along.
   */
  const coManager = await createCitizen(prisma, {
    handle: "verwalter",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Blaupause",
    createdById: owner.entity.id,
    managerCitizenIds: [coManager.entity.id],
    ...futureEvent(),
  });
  await signIn(coManager.user);
  await page.goto(`/app/events/${event.id}/settings`);
  await expect(page.getByRole("heading", { name: "Stammdaten" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Als Vorlage speichern" }),
  ).toHaveCount(0);

  expect(await prisma.eventTemplate.count()).toBe(0);
});

test("the owner adds a visibility role to a restricted template, and the saved role stays", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const savedRole = await createRole(prisma, { name: "Einzelrolle" });
  const addedRole = await createRole(prisma, { name: "Schützenrolle" });
  const { template } = await createEventTemplate(prisma, {
    name: "Besatzungsvorlage",
    ownerId: owner.entity.id,
    visibility: EventVisibility.RESTRICTED,
    visibilityRoleIds: [savedRole.id],
  });

  await signIn(owner.user);
  await page.goto(`/app/events/templates/${template.id}`);
  await waitForAppShellHydration(page);

  await expect(rolePickerChips(page)).toHaveText([savedRole.name]);
  await pickRoles(page.getByRole("button", { name: "Rolle auswählen" }), [
    addedRole.name,
  ]);
  await expect(rolePickerChips(page)).toHaveText([
    savedRole.name,
    addedRole.name,
  ]);

  await sectionByHeading(page, "Sichtbarkeit")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(async () => {
      const { visibilityRoles } = await prisma.eventTemplate.findUniqueOrThrow({
        where: { id: template.id },
        include: { visibilityRoles: true },
      });
      return visibilityRoles.map(({ roleId }) => roleId).toSorted();
    })
    .toEqual([savedRole.id, addedRole.id].toSorted());
});

test("starred templates come first in the list and form their own group in the template choice", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const createTemplate = async (name: string, hoursAgo: number) => {
    const { template } = await createEventTemplate(prisma, {
      name,
      ownerId: owner.entity.id,
    });
    await prisma.eventTemplate.update({
      where: { id: template.id },
      data: { updatedAt: new Date(Date.now() - hoursAgo * ONE_HOUR_MS) },
    });
    return template;
  };
  /** Without favorites, the list shows the last change first */
  const alpha = await createTemplate("Alpha", 3);
  await createTemplate("Bravo", 2);
  const charlie = await createTemplate("Charlie", 1);
  const favoriteTemplateIds = async () =>
    (
      await prisma.favorite.findMany({
        where: { citizenId: owner.entity.id },
        select: { eventTemplateId: true },
      })
    )
      .map((favorite) => favorite.eventTemplateId)
      .toSorted();
  const templateLinks = page
    .getByRole("table")
    .getByRole("link", { name: /^(Alpha|Bravo|Charlie)$/ });

  await signIn(owner.user);
  await page.goto("/app/events/templates");
  await expect(templateLinks).toHaveText(["Charlie", "Bravo", "Alpha"]);

  await clickUntilVisible(
    page.getByRole("button", { name: "Alpha als Favorit speichern" }),
    page.getByRole("button", { name: "Alpha aus den Favoriten entfernen" }),
  );
  await expect.poll(favoriteTemplateIds).toEqual([alpha.id]);

  await page.goto(`/app/events/templates/${charlie.id}`);
  await clickUntilVisible(
    page.getByRole("button", { name: "Als Favorit speichern", exact: true }),
    page.getByRole("button", { name: "Favorit entfernen", exact: true }),
  );
  await expect
    .poll(favoriteTemplateIds)
    .toEqual([alpha.id, charlie.id].toSorted());

  await page.goto("/app/events/templates");
  await expect(templateLinks).toHaveText(["Charlie", "Alpha", "Bravo"]);

  await page.goto("/app/events");
  await clickUntilVisible(
    page.getByRole("button", { name: "Event erstellen" }),
    modal(page, "Neues Event"),
  );
  const templatePicker = modal(page, "Neues Event").getByLabel(
    "Vorlage (optional)",
  );
  /** The role engine of Playwright finds no group in a select */
  await expect(
    templatePicker.locator('optgroup[label="Favoriten"] > option'),
  ).toHaveText(["Alpha", "Charlie"]);
  await expect(
    templatePicker.locator('optgroup[label="Weitere Vorlagen"] > option'),
  ).toHaveText(["Bravo"]);
});

test("the picker of templates offers only the usable templates, and a template prefills the roles and the participation of the new event", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createOwner(prisma);
  const other = await createOwner(prisma, "otherowner");
  const templateRole = await createRole(prisma, { name: "Vorlagenrolle" });
  const addedRole = await createRole(prisma, { name: "Zusatzrolle" });
  const { template } = await createEventTemplate(prisma, {
    name: "Eingeschränkte Vorlage",
    ownerId: owner.entity.id,
    visibility: EventVisibility.RESTRICTED,
    visibilityRoleIds: [templateRole.id],
  });
  await prisma.eventTemplate.update({
    where: { id: template.id },
    data: { participationEnabled: false },
  });
  await createEventTemplate(prisma, {
    name: "Gelöschte Vorlage",
    ownerId: owner.entity.id,
    deletedAt: new Date(),
  });
  await createEventTemplate(prisma, {
    name: "Fremde Vorlage",
    ownerId: other.entity.id,
  });

  await signIn(owner.user);
  await page.goto("/app/events");
  await clickUntilVisible(
    page.getByRole("button", { name: "Event erstellen" }),
    modal(page, "Neues Event"),
  );

  const createDialog = modal(page, "Neues Event");
  const templatePicker = createDialog.getByLabel("Vorlage (optional)");
  await expect(templatePicker).toBeVisible();
  await expect(
    templatePicker.getByRole("option", { name: "Eingeschränkte Vorlage" }),
  ).toBeAttached();
  await expect(
    templatePicker.getByRole("option", { name: "Gelöschte Vorlage" }),
  ).toHaveCount(0);
  await expect(
    templatePicker.getByRole("option", { name: "Fremde Vorlage" }),
  ).toHaveCount(0);

  const participation = createDialog.getByLabel("Teilnahme", { exact: true });
  const participationSummary = formSection(createDialog, "Teilnahme").locator(
    "summary",
  );
  await expect(participation).toBeChecked();
  await expect(participationSummary).toContainText("Aktiviert");
  await openFormSection(createDialog, "Sichtbarkeit");
  const chips = rolePickerChips(createDialog);
  await expect(chips).toHaveCount(0);

  await templatePicker.selectOption({ label: "Eingeschränkte Vorlage" });
  await expect(chips).toHaveText([templateRole.name]);
  await expect(participation).not.toBeChecked();
  await expect(participationSummary).toContainText("Deaktiviert");
  await templatePicker.selectOption({ label: "Ohne Vorlage" });
  await expect(chips).toHaveCount(0);
  await templatePicker.selectOption({ label: "Eingeschränkte Vorlage" });
  await expect(chips).toHaveText([templateRole.name]);

  await pickRoles(
    createDialog.getByRole("button", { name: "Rolle auswählen" }),
    [addedRole.name],
  );
  await expect(chips).toHaveText(
    [addedRole.name, templateRole.name].toSorted(),
  );

  await fillUntilValue(createDialog.getByLabel("Start"), "2999-01-01T18:00");
  await fillUntilValue(createDialog.getByLabel("Ende"), "2999-01-01T20:00");
  await createDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page).toHaveURL(/\/app\/events\/[^/]+$/);

  const event = await prisma.event.findFirstOrThrow({
    where: { name: "Eingeschränkte Vorlage" },
    include: {
      accessGrants: { where: { level: { not: AccessGrantLevel.owner } } },
    },
  });
  /** Restricted: no "everyone" grant, only the View grants of the roles */
  expect(
    event.accessGrants.map(({ granteeKind, granteeRoleId, level }) => ({
      granteeKind,
      granteeRoleId,
      level,
    })),
  ).toEqual(
    expect.arrayContaining(
      [templateRole.id, addedRole.id].map((roleId) => ({
        granteeKind: AccessGrantGranteeKind.role,
        granteeRoleId: roleId,
        level: AccessGrantLevel.view,
      })),
    ),
  );
  expect(event.accessGrants).toHaveLength(2);
  expect(event.participationEnabled).toBe(false);
  await expect(page.getByRole("link", { name: "Übersicht" })).toBeVisible();
  await expect(
    page.locator(`a[href="/app/events/${event.id}/participants"]`),
  ).toHaveCount(0);
});
