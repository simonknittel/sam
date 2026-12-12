import type { Page } from "@playwright/test";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  type PrismaClient,
} from "@sam-monorepo/database/client";
import {
  AccessLevel,
  assignRole,
  BriefingAudienceKind,
  citizenGrant,
  createAppEvent,
  createCitizen,
  createEventBriefingPage,
  createParticipant,
  createRole,
  createRoleTag,
  createWikiPage,
  EventSource,
  futureEvent,
  ONE_DAY_MS,
  ONE_HOUR_MS,
  roleGrant,
  updateBriefingPageAudiences,
  wikiDocument,
  WikiPageEditability,
  WikiPageVisibility,
  wikiParagraph,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  closeRolePicker,
  modal,
  NOT_FOUND_TEXT,
  openRolePicker,
  pickFromSearch,
  rolePickerChips,
  rolePickerOption,
  rolePickerTag,
  SAVED_TEXT,
  sectionByHeading,
  toggleLabel,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

/**
 * The trailing space keeps the caption span inside the badge out of the match.
 */
const audienceBadge = (page: Page) =>
  page.getByText(/^Sichtbar für: /).filter({ visible: true });

const audienceBadgeButton = (page: Page) =>
  page.getByRole("button", { name: /^Sichtbar für: / });

const permissionsButton = (page: Page) =>
  page.getByRole("button", { name: "Berechtigungen", exact: true });

const editModeToggle = (page: Page) =>
  page.locator("article button[aria-pressed]");

/** The grants of a page as `level:kind:grantee`, sorted */
const findPageGrants = async (prisma: PrismaClient, pageId: string) =>
  (
    await prisma.accessGrant.findMany({
      where: { wikiPageId: pageId },
      select: {
        granteeKind: true,
        granteeCitizenId: true,
        granteeRoleId: true,
        granteePositionId: true,
        level: true,
      },
    })
  )
    .map(
      (grant) =>
        `${grant.level}:${grant.granteeKind}:${grant.granteeCitizenId ?? grant.granteeRoleId ?? grant.granteePositionId ?? ""}`,
    )
    .toSorted();

/**
 * `createAppEvent()` writes only the old columns of an event. The owner gives
 * the organizer the event and its briefing, the "everyone" View grant shows
 * the event to every citizen with `event;read`.
 */
const giveEventToOrganizer = async (
  prisma: PrismaClient,
  eventId: string,
  organizerId: string,
) => {
  await prisma.event.update({
    where: { id: eventId },
    data: { ownerId: organizerId },
  });
  await prisma.accessGrant.createMany({
    data: [
      {
        eventId,
        granteeKind: AccessGrantGranteeKind.everyone,
        level: AccessGrantLevel.view,
      },
    ],
    skipDuplicates: true,
  });
};

test("a RESTRICTED page is readable for its role members and invisible to the rest", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const readerRole = await createRole(prisma, { name: "geheim-leser" });
  const member = await createCitizen(prisma, { handle: "member" });
  await assignRole(prisma, member.entity, readerRole);
  const outsider = await createCitizen(prisma, { handle: "outsider" });
  const restrictedPage = await createWikiPage(prisma, {
    title: "Geheimplan",
    visibility: WikiPageVisibility.RESTRICTED,
    grants: [roleGrant(readerRole.id, AccessLevel.View)],
    content: wikiDocument(wikiParagraph("Streng vertraulicher Inhalt.")),
  });
  const publicPage = await createWikiPage(prisma, {
    title: "Öffentlich",
    visibility: WikiPageVisibility.PUBLIC,
  });

  await signIn(member.user);
  await page.goto(`/app/wiki/${restrictedPage.id}/${restrictedPage.slug}`);
  await expect(
    page.getByText("Streng vertraulicher Inhalt.").filter({ visible: true }),
  ).toBeVisible();

  await switchUser(outsider.user);

  await page.goto(`/app/wiki/${restrictedPage.id}/${restrictedPage.slug}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await page.goto(`/app/wiki/${publicPage.id}/${publicPage.slug}`);
  await expect(
    page.getByRole("link", { name: "Öffentlich" }).first(),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Geheimplan" })).toHaveCount(0);
});

test("INHERIT is bounded by the parent's read access", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const readerRole = await createRole(prisma, { name: "abteilung" });
  const member = await createCitizen(prisma, { handle: "member" });
  await assignRole(prisma, member.entity, readerRole);
  const outsider = await createCitizen(prisma, { handle: "outsider" });

  const parent = await createWikiPage(prisma, {
    title: "Abteilungsseite",
    visibility: WikiPageVisibility.RESTRICTED,
    grants: [roleGrant(readerRole.id, AccessLevel.View)],
  });
  const child = await createWikiPage(prisma, {
    title: "Unterseite",
    parentId: parent.id,
    content: wikiDocument(wikiParagraph("Interne Details.")),
  });

  await signIn(member.user);
  await page.goto(`/app/wiki/${child.id}/${child.slug}`);
  await expect(
    page.getByText("Interne Details.").filter({ visible: true }),
  ).toBeVisible();

  await switchUser(outsider.user);
  await page.goto(`/app/wiki/${child.id}/${child.slug}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
});

test("a top-level INHERIT page is only visible with wiki;manage", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "manager",
    permissionStrings: ["wiki;manage"],
  });
  const regular = await createCitizen(prisma, { handle: "regular" });
  const unmanagedPage = await createWikiPage(prisma, {
    title: "Entwurf",
    content: wikiDocument(wikiParagraph("Noch nicht freigegeben.")),
  });

  await signIn(manager.user);
  await page.goto(`/app/wiki/${unmanagedPage.id}/${unmanagedPage.slug}`);
  await expect(
    page.getByText("Noch nicht freigegeben.").filter({ visible: true }),
  ).toBeVisible();

  await switchUser(regular.user);
  await page.goto(`/app/wiki/${unmanagedPage.id}/${unmanagedPage.slug}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
});

test("the edit-mode toggle only shows for users with edit permission", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const editor = await createCitizen(prisma, { handle: "editor" });
  const reader = await createCitizen(prisma, { handle: "reader" });

  const editorRole = await createRole(prisma, { name: "redaktion" });
  await assignRole(prisma, editor.entity, editorRole);

  const wikiPage = await createWikiPage(prisma, {
    title: "Ankündigungen",
    visibility: WikiPageVisibility.PUBLIC,
    editability: WikiPageEditability.RESTRICTED,
    grants: [roleGrant(editorRole.id, AccessLevel.Edit)],
  });

  await signIn(editor.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await expect(editModeToggle(page)).toBeVisible();

  await switchUser(reader.user);
  await page.goto(`/app/wiki/${wikiPage.id}/${wikiPage.slug}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Ankündigungen" }),
  ).toBeVisible();
  await expect(editModeToggle(page)).toHaveCount(0);
});

test("an outsider gets neither a collab token nor the export of a RESTRICTED page, and a reader gets a read-only token", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const readerRole = await createRole(prisma, { name: "geheim-leser" });
  const reader = await createCitizen(prisma, { handle: "reader" });
  await assignRole(prisma, reader.entity, readerRole);
  const outsider = await createCitizen(prisma, { handle: "outsider" });
  const restrictedPage = await createWikiPage(prisma, {
    title: "Geheimplan",
    visibility: WikiPageVisibility.RESTRICTED,
    editability: WikiPageEditability.RESTRICTED,
    grants: [roleGrant(readerRole.id, AccessLevel.View)],
    content: wikiDocument(wikiParagraph("Streng vertraulicher Inhalt.")),
  });
  const collabTokenPath = `/api/wiki/${restrictedPage.id}/collab-token`;
  const exportPath = `/api/wiki/${restrictedPage.id}/export`;

  await signIn(outsider.user);
  const outsiderToken = await page.request.get(collabTokenPath);
  expect(outsiderToken.status()).toBe(403);
  expect(await outsiderToken.json()).not.toHaveProperty("token");
  const outsiderExport = await page.request.get(exportPath);
  expect(outsiderExport.status()).toBe(404);
  expect(await outsiderExport.text()).not.toContain(
    "Streng vertraulicher Inhalt.",
  );

  await switchUser(reader.user);
  const readerToken = await page.request.get(collabTokenPath);
  expect(readerToken.status()).toBe(200);
  expect(await readerToken.json()).toMatchObject({
    token: expect.any(String),
    canEdit: false,
  });
});

test("the header badge names who may read the page", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-manager",
    permissionStrings: ["wiki;manage"],
  });
  const readerRole = await createRole(prisma, { name: "logistik" });
  const editorRole = await createRole(prisma, { name: "redaktion" });

  const publicPage = await createWikiPage(prisma, {
    title: "Handbuch",
    visibility: WikiPageVisibility.PUBLIC,
  });
  const roleRestrictedPage = await createWikiPage(prisma, {
    title: "Logistikplan",
    visibility: WikiPageVisibility.RESTRICTED,
    grants: [roleGrant(readerRole.id, AccessLevel.View)],
  });
  const editablePage = await createWikiPage(prisma, {
    title: "Einsatzjournal",
    visibility: WikiPageVisibility.RESTRICTED,
    editability: WikiPageEditability.RESTRICTED,
    grants: [roleGrant(editorRole.id, AccessLevel.Edit)],
  });
  const privatePage = await createWikiPage(prisma, {
    title: "Notizen",
    visibility: WikiPageVisibility.RESTRICTED,
  });

  await signIn(manager.user);

  await page.goto(`/app/wiki/${publicPage.id}/${publicPage.slug}`);
  await expect(audienceBadge(page)).toContainText("Sichtbar für: alle");

  await page.goto(
    `/app/wiki/${roleRestrictedPage.id}/${roleRestrictedPage.slug}`,
  );
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: ausgewählte Rollen",
  );

  await page.goto(`/app/wiki/${editablePage.id}/${editablePage.slug}`);
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: ausgewählte Rollen",
  );

  await page.goto(`/app/wiki/${privatePage.id}/${privatePage.slug}`);
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: nur Besitzer & Manager",
  );
});

test("only page managers open the permissions from the badge", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const readerRole = await createRole(prisma, { name: "abteilung" });
  const reader = await createCitizen(prisma, { handle: "leser" });
  await assignRole(prisma, reader.entity, readerRole);
  const manager = await createCitizen(prisma, {
    handle: "verwalter",
    permissionStrings: ["wiki;manage"],
  });

  const wikiPage = await createWikiPage(prisma, {
    title: "Abteilungsseite",
    visibility: WikiPageVisibility.RESTRICTED,
    grants: [roleGrant(readerRole.id, AccessLevel.View)],
  });
  const href = `/app/wiki/${wikiPage.id}/${wikiPage.slug}`;

  await signIn(reader.user);
  await page.goto(href);
  await expect(audienceBadge(page)).toHaveText(
    "Sichtbar für: ausgewählte Rollen",
  );
  await expect(audienceBadgeButton(page)).toHaveCount(0);
  await expect(permissionsButton(page)).toHaveCount(0);

  await switchUser(manager.user);
  await page.goto(href);
  await clickUntilVisible(
    audienceBadgeButton(page),
    modal(page, "Berechtigungen"),
  );
});

test("the briefing badge names the event scope of the page", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "einsatzleiter",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Sichtbarkeit",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  await giveEventToOrganizer(prisma, event.id, manager.entity.id);
  const rootPage = event.wikiPages[0]!;
  const position = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Marine" },
  });
  const participantsPage = await createEventBriefingPage(prisma, {
    eventId: event.id,
    parentId: rootPage.id,
    title: "Ablauf",
    view: BriefingAudienceKind.Participants,
  });
  const inheritingPage = await createEventBriefingPage(prisma, {
    eventId: event.id,
    parentId: participantsPage.id,
    title: "Zeitplan",
  });
  const positionPage = await createEventBriefingPage(prisma, {
    eventId: event.id,
    parentId: rootPage.id,
    title: "Enterkommando",
    view: BriefingAudienceKind.Position,
    positionId: position.id,
  });

  await signIn(manager.user);

  await page.goto(`/app/events/${event.id}/briefing`);
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: Event-Manager",
  );
  await expect(permissionsButton(page)).toBeVisible();

  await page.goto(
    `/app/events/${event.id}/briefing/${participantsPage.id}/${participantsPage.slug}`,
  );
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: Eventteilnehmer",
  );

  await page.goto(
    `/app/events/${event.id}/briefing/${inheritingPage.id}/${inheritingPage.slug}`,
  );
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: Eventteilnehmer",
  );

  await page.goto(
    `/app/events/${event.id}/briefing/${positionPage.id}/${positionPage.slug}`,
  );
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: Aufstellung „Marine“",
  );
});

test("the briefing dialog shows who has access and saves a new read scope", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, {
    handle: "einsatzleiter",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Zugriff",
    createdById: organizer.entity.id,
    ...futureEvent(),
  });
  await giveEventToOrganizer(prisma, event.id, organizer.entity.id);
  const rootPage = event.wikiPages[0]!;
  await updateBriefingPageAudiences(prisma, rootPage.id, {
    view: BriefingAudienceKind.All,
    edit: BriefingAudienceKind.Managers,
  });
  const childPage = await createEventBriefingPage(prisma, {
    eventId: event.id,
    parentId: rootPage.id,
    title: "Ablauf",
  });

  await signIn(organizer.user);
  await page.goto(
    `/app/events/${event.id}/briefing/${childPage.id}/${childPage.slug}`,
  );
  const permissionsDialog = modal(page, "Berechtigungen");
  await clickUntilVisible(permissionsButton(page), permissionsDialog);

  await permissionsDialog
    .getByRole("button", { name: "Wer hat Zugriff?" })
    .click();
  const accessTable = permissionsDialog.getByRole("table");
  await expect(
    accessTable.getByRole("row", { name: /Alle mit Event-Zugriff/ }),
  ).toContainText(`geerbt von "${rootPage.title}"`);
  await expect(
    accessTable.getByRole("row", { name: /Event-Manager/ }),
  ).toBeVisible();

  await toggleLabel(sectionByHeading(page, "Lesen"), /^Teilnehmer$/).click();
  await permissionsDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(() => findPageGrants(prisma, childPage.id))
    .toEqual([
      `${AccessGrantLevel.view}:${AccessGrantGranteeKind.event_participants}:`,
    ]);
  await expect(audienceBadge(page)).toContainText(
    "Sichtbar für: Eventteilnehmer",
  );
});

test("a briefing page for the participants stays hidden from a citizen until the citizen takes part", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, {
    handle: "einsatzleiter",
    permissionStrings: ["event;read"],
  });
  const citizen = await createCitizen(prisma, {
    handle: "zuschauer",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Geheimhaltung",
    createdById: organizer.entity.id,
    ...futureEvent(),
  });
  await giveEventToOrganizer(prisma, event.id, organizer.entity.id);
  const rootPage = event.wikiPages[0]!;
  await updateBriefingPageAudiences(prisma, rootPage.id, {
    view: BriefingAudienceKind.All,
    edit: BriefingAudienceKind.Managers,
  });
  const participantsPage = await createEventBriefingPage(prisma, {
    eventId: event.id,
    parentId: rootPage.id,
    title: "Ablauf",
    view: BriefingAudienceKind.Participants,
  });
  const briefingPath = `/app/events/${event.id}/briefing`;
  const participantsPagePath = `${briefingPath}/${participantsPage.id}/${participantsPage.slug}`;
  const treeLink = page.getByRole("link", { name: "Ablauf", exact: true });

  await signIn(citizen.user);
  await page.goto(briefingPath);
  await expect(audienceBadge(page)).toContainText("Sichtbar für: alle");
  await expect(treeLink).toHaveCount(0);

  await page.goto(participantsPagePath);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  await createParticipant(prisma, {
    eventId: event.id,
    citizen,
    source: EventSource.APP,
  });
  await page.goto(participantsPagePath);
  await expect(
    page.getByRole("heading", { level: 1, name: "Ablauf" }),
  ).toBeVisible();
  await page.goto(briefingPath);
  await expect(treeLink).toBeVisible();
});

test("a finished event leaves its managers the badge without the dialog", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "rueckblick-leiter",
    permissionStrings: ["event;read"],
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Rückblick",
    createdById: manager.entity.id,
    startTime: new Date(Date.now() - ONE_DAY_MS),
    endTime: new Date(Date.now() - ONE_DAY_MS + 2 * ONE_HOUR_MS),
  });
  await giveEventToOrganizer(prisma, event.id, manager.entity.id);

  await signIn(manager.user);
  await page.goto(`/app/events/${event.id}/briefing`);

  await expect(audienceBadge(page)).toHaveText("Sichtbar für: Event-Manager");
  await expect(audienceBadgeButton(page)).toHaveCount(0);
  await expect(permissionsButton(page)).toHaveCount(0);
});

test("the role picker of a child page offers the read roles of the parent, and a tag filters only these roles", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "tag-verwalter",
    permissionStrings: ["wiki;manage", "otherRole;read;roleId=*"],
  });
  const pilotRole = await createRole(prisma, { name: "Pilot" });
  const navigatorRole = await createRole(prisma, { name: "Navigator" });
  const engineerRole = await createRole(prisma, { name: "Ingenieur" });
  const traderRole = await createRole(prisma, { name: "Händler" });
  await createRoleTag(prisma, {
    name: "Flugbetrieb",
    roles: [pilotRole, navigatorRole, engineerRole],
  });

  /** The parent narrows the offer: the engineers cannot read it */
  const parentPage = await createWikiPage(prisma, {
    title: "Flugdienst",
    visibility: WikiPageVisibility.RESTRICTED,
    grants: [
      roleGrant(pilotRole.id, AccessLevel.View),
      roleGrant(navigatorRole.id, AccessLevel.View),
      roleGrant(traderRole.id, AccessLevel.View),
    ],
  });
  const childPage = await createWikiPage(prisma, {
    title: "Dienstplan",
    parentId: parentPage.id,
  });

  await signIn(manager.user);
  await page.goto(`/app/wiki/${childPage.id}/${childPage.slug}`);
  const permissionsDialog = modal(page, "Berechtigungen");
  await clickUntilVisible(permissionsButton(page), permissionsDialog);

  const readSection = sectionByHeading(page, "Lesen");
  await toggleLabel(readSection, /^Eingeschränkt$/).click();
  const trigger = readSection.getByRole("button", { name: "Rolle auswählen" });

  const popover = await openRolePicker(trigger);
  const options = popover.getByRole("option");
  await expect(rolePickerOption(popover, "Händler")).toBeVisible();
  await expect(rolePickerOption(popover, "Ingenieur")).toHaveCount(0);

  await rolePickerTag(popover, "Flugbetrieb").click();
  await expect(options).toHaveText(["Navigator", "Pilot"]);
  await expect(rolePickerChips(readSection)).toHaveCount(0);
  await rolePickerOption(popover, "Navigator").click();
  await rolePickerOption(popover, "Pilot").click();
  await closeRolePicker(popover);
  await expect(permissionsDialog).toBeVisible();
  await expect(rolePickerChips(readSection)).toHaveText(["Navigator", "Pilot"]);

  await permissionsDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(() => findPageGrants(prisma, childPage.id))
    .toEqual(
      [
        `${AccessGrantLevel.view}:${AccessGrantGranteeKind.role}:${pilotRole.id}`,
        `${AccessGrantLevel.view}:${AccessGrantGranteeKind.role}:${navigatorRole.id}`,
      ].toSorted(),
    );
  expect(
    (await prisma.wikiPage.findUniqueOrThrow({ where: { id: childPage.id } }))
      .visibility,
  ).toBe(WikiPageVisibility.RESTRICTED);
});

test("the owner gives a citizen without a role Edit on a restricted page, and the citizen can edit it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "seitenbesitzer",
    permissionStrings: ["citizen;read"],
  });
  const editor = await createCitizen(prisma, { handle: "redakteurin" });
  const wikiPage = await createWikiPage(prisma, {
    title: "Einsatzjournal",
    visibility: WikiPageVisibility.RESTRICTED,
    editability: WikiPageEditability.RESTRICTED,
    ownerId: owner.entity.id,
  });
  const href = `/app/wiki/${wikiPage.id}/${wikiPage.slug}`;

  await signIn(owner.user);
  await page.goto(href);
  const permissionsDialog = modal(page, "Berechtigungen");
  await clickUntilVisible(permissionsButton(page), permissionsDialog);
  await pickFromSearch(
    page,
    sectionByHeading(page, "Bearbeiten").getByRole("combobox", {
      name: "Citizens",
    }),
    "redakteurin",
  );
  await permissionsDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() => findPageGrants(prisma, wikiPage.id))
    .toEqual([
      `${AccessGrantLevel.edit}:${AccessGrantGranteeKind.citizen}:${editor.entity.id}`,
    ]);

  await switchUser(editor.user);
  await page.goto(href);
  await expect(editModeToggle(page)).toBeVisible();
  const token = await page.request.get(`/api/wiki/${wikiPage.id}/collab-token`);
  expect(await token.json()).toMatchObject({ canEdit: true });
});

test("a page manager sees the owner but cannot transfer it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "besitzerin",
    permissionStrings: ["citizen;read"],
  });
  const manager = await createCitizen(prisma, {
    handle: "seitenmanager",
    permissionStrings: ["citizen;read"],
  });
  const wikiPage = await createWikiPage(prisma, {
    title: "Flottenhandbuch",
    visibility: WikiPageVisibility.RESTRICTED,
    ownerId: owner.entity.id,
    grants: [citizenGrant(manager.entity.id, AccessLevel.Manage)],
  });
  const href = `/app/wiki/${wikiPage.id}/${wikiPage.slug}`;
  const permissionsDialog = modal(page, "Berechtigungen");
  const ownerSection = sectionByHeading(page, "Besitzer");

  await signIn(manager.user);
  await page.goto(href);
  await clickUntilVisible(permissionsButton(page), permissionsDialog);
  await expect(ownerSection).toContainText("Aktueller Besitzer: besitzerin");
  await expect(
    sectionByHeading(page, "Manager").getByRole("link", {
      name: "seitenmanager",
    }),
  ).toBeVisible();
  await expect(ownerSection.getByRole("combobox")).toHaveCount(0);

  /** Without the owner fields, the save keeps the owner */
  await permissionsDialog.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() => findPageGrants(prisma, wikiPage.id))
    .toEqual([
      `${AccessGrantLevel.manage}:${AccessGrantGranteeKind.citizen}:${manager.entity.id}`,
    ]);
  expect(
    (await prisma.wikiPage.findUniqueOrThrow({ where: { id: wikiPage.id } }))
      .ownerId,
  ).toBe(owner.entity.id);

  await switchUser(owner.user);
  await page.goto(href);
  await clickUntilVisible(permissionsButton(page), permissionsDialog);
  await expect(
    ownerSection.getByRole("combobox", { name: "Citizen", exact: true }),
  ).toBeVisible();
});
