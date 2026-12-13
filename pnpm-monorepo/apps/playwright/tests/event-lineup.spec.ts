import type { Page } from "@playwright/test";
import {
  EventPositionRoleMatch,
  type PrismaClient,
} from "@sam-monorepo/database/client";
import { EventContainerKind } from "@sam-monorepo/domain";
import { expectAuditEvents } from "../fixtures/audit";
import {
  assignRole,
  createAppEvent,
  createCitizen,
  createParticipant,
  createRole,
  createVariant,
  EventSource,
  EventVisibility,
  futureEvent,
  LINEUP_PERMISSIONS,
} from "../fixtures/factories";
import {
  BAD_REQUEST_TEXT,
  clickUntilVisible,
  FORBIDDEN_TEXT,
  hoverUntilVisible,
  inlineEditorTrigger,
  modal,
  openPositionCitizenModal,
  pickRoles,
  positionCitizenChoice,
  rolePickerChips,
  saveInlineEditor,
  toggleLabel,
  variantPickerPopover,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { dragNarration } from "../fixtures/sortable-list";
import {
  dragInTreeByMouse,
  dropByKeyboard,
  moveInTreeByKeyboard,
  TreeDropZone,
  TreeMoveKey,
} from "../fixtures/sortable-tree";
import { expect, test } from "../fixtures/test";

const DELETED_CITIZEN_LABEL = "Gelöschter Citizen";

test("a manager builds a lineup: create, rename, require a ship, duplicate, delete", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Retaliator",
    variantName: "Retaliator Bomber",
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Aufstellung",
    createdById: manager.entity.id,
    ...futureEvent(),
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  await waitForAppShellHydration(page);

  await expect(page.getByText("Keine Posten vorhanden.")).toBeVisible();

  const createDialog = modal(page, "Posten hinzufügen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Posten hinzufügen" }).first(),
    createDialog,
  );
  await createDialog.getByLabel("Name").fill("Pilot");
  await createDialog
    .getByLabel("Beschreibung (optional)")
    .fill("Fliegt das Schiff.");
  const shipPickerTrigger = createDialog.getByRole("button", {
    name: "Schiff auswählen",
  });
  const shipPicker = variantPickerPopover(page);
  const bomberOption = shipPicker.getByRole("option", {
    name: "Retaliator Bomber",
  });
  await clickUntilVisible(shipPickerTrigger, shipPicker);
  await expect(bomberOption).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(shipPicker).toBeHidden();
  await expect(createDialog.getByLabel("Name")).toHaveValue("Pilot");

  await clickUntilVisible(shipPickerTrigger, shipPicker);
  await bomberOption.click();
  await expect(bomberOption).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Escape");
  await expect(shipPicker).toBeHidden();
  await expect(
    createDialog.getByRole("list", { name: "Erforderliche Schiffe" }),
  ).toContainText("Retaliator Bomber");
  await createDialog
    .getByRole("button", { name: "Speichern", exact: true })
    .click();

  await expect
    .poll(() => prisma.eventPosition.count({ where: { eventId: event.id } }))
    .toBe(1);

  const pilot = await prisma.eventPosition.findFirstOrThrow({
    where: { eventId: event.id },
    include: { requiredVariants: true },
  });
  expect(pilot).toMatchObject({
    name: "Pilot",
    description: "Fliegt das Schiff.",
  });
  expect(pilot.requiredVariants.map(({ variantId }) => variantId)).toEqual([
    variant.id,
  ]);
  await expect(
    page.getByRole("link", { name: "Retaliator Bomber" }),
  ).toBeVisible();

  /**
   * The only inline editor on the page while the lineup holds a single position
   */
  const nameInput = page.locator('input[name="name"]');
  await clickUntilVisible(inlineEditorTrigger(page), nameInput);
  await nameInput.fill("Chefpilot");
  await saveInlineEditor(page);
  await expect
    .poll(() =>
      prisma.eventPosition.findUniqueOrThrow({ where: { id: pilot.id } }),
    )
    .toMatchObject({ name: "Chefpilot" });

  /**
   * Only an opened accordion offers the actions of its position, thus each
   * action button is unambiguous.
   */
  await clickUntilVisible(
    page.getByTitle("Details öffnen"),
    page.getByRole("button", { name: "Posten duplizieren" }),
  );
  await page.getByRole("button", { name: "Posten duplizieren" }).click();

  await expect
    .poll(() => prisma.eventPosition.count({ where: { eventId: event.id } }))
    .toBe(2);
  const positions = await prisma.eventPosition.findMany({
    where: { eventId: event.id },
    orderBy: { order: "asc" },
    include: { requiredVariants: true },
  });
  expect(positions.map((position) => position.name)).toEqual([
    "Chefpilot",
    "Chefpilot",
  ]);
  expect(positions[0]!.id).toBe(pilot.id);
  expect(
    positions[1]!.requiredVariants.map(({ variantId }) => variantId),
  ).toEqual([variant.id]);

  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    page.getByRole("button", { name: "Posten löschen" }),
    deleteDialog,
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();

  await expect
    .poll(async () => {
      const remaining = await prisma.eventPosition.findMany({
        where: { eventId: event.id },
        select: { id: true },
      });
      return remaining.map(({ id }) => id);
    })
    .toEqual([positions[1]!.id]);

  await expectAuditEvents(prisma, [
    "EVENT_POSITION_CREATED_V2",
    "EVENT_POSITION_NAME_UPDATED",
    "EVENT_POSITION_COPIED",
    "EVENT_POSITION_DELETED",
  ]);
});

test("a manager enables the lineup, and a viewer who got a 403 before then sees the tab Aufstellung", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const viewer = await createCitizen(prisma, {
    handle: "posten-gast",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Freigabe",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Navigator" },
  });

  await signIn(viewer.user);
  await page.goto(`/app/events/${event.id}`);
  await expect(page.getByRole("link", { name: "Übersicht" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Aufstellung", exact: true }),
  ).toHaveCount(0);

  await page.goto(`/app/events/${event.id}/lineup`);
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
  await expect(page.getByRole("link", { name: "Übersicht" })).toBeVisible();

  await switchUser(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  await waitForAppShellHydration(page);
  await toggleLabel(page, "Deaktiviert").click();

  await expect
    .poll(() => prisma.event.findUniqueOrThrow({ where: { id: event.id } }))
    .toMatchObject({ lineupEnabled: true });

  await switchUser(viewer.user);
  await page.goto(`/app/events/${event.id}`);
  await expect(
    page.getByRole("link", { name: "Aufstellung", exact: true }),
  ).toBeVisible();
});

const lineupOf = async (prisma: PrismaClient, eventId: string) => {
  const positions = await prisma.eventPosition.findMany({
    where: { eventId },
    orderBy: { order: "asc" },
    select: { name: true, parentPositionId: true },
  });
  return positions.map(({ name, parentPositionId }) =>
    parentPositionId ? `${name} (untergeordnet)` : name,
  );
};

const positionHandle = (page: Page, name: string) =>
  page.getByRole("button", { name: `"${name}" verschieben` });

test("a manager reorders the positions and puts them into a position with and without children with the mouse", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Reihenfolge",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  const first = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Erster Posten", order: 0 },
  });
  const second = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Zweiter Posten", order: 1 },
  });
  const third = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Dritter Posten", order: 2 },
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  await waitForAppShellHydration(page);
  await expect(page.getByText("Erster Posten")).toBeVisible();

  await dragInTreeByMouse(
    positionHandle(page, "Zweiter Posten"),
    positionHandle(page, "Erster Posten"),
    TreeDropZone.Before,
  );

  await expect
    .poll(() => lineupOf(prisma, event.id))
    .toEqual(["Zweiter Posten", "Erster Posten", "Dritter Posten"]);
  /**
   * The rows show the order from the server, without a local copy. Thus the
   * new order shows that the action refreshed the page.
   */
  await expect(inlineEditorTrigger(page)).toHaveText([
    "Zweiter Posten",
    "Erster Posten",
    "Dritter Posten",
  ]);

  await dragInTreeByMouse(
    positionHandle(page, "Erster Posten"),
    positionHandle(page, "Zweiter Posten"),
    TreeDropZone.Inside,
  );

  await expect
    .poll(() =>
      prisma.eventPosition.findUniqueOrThrow({
        where: { id: first.id },
        select: { parentPositionId: true },
      }),
    )
    .toEqual({ parentPositionId: second.id });
  // The handles work again when the page shows the new order
  await expect(positionHandle(page, "Dritter Posten")).toHaveAttribute(
    "aria-disabled",
    "false",
  );

  // A drop into a position that shows its children makes the first child
  await dragInTreeByMouse(
    positionHandle(page, "Dritter Posten"),
    positionHandle(page, "Zweiter Posten"),
    TreeDropZone.Inside,
  );

  await expect
    .poll(() =>
      prisma.eventPosition.findMany({
        where: { parentPositionId: second.id },
        orderBy: { order: "asc" },
        select: { id: true },
      }),
    )
    .toEqual([{ id: third.id }, { id: first.id }]);
  await expectAuditEvents(prisma, ["EVENT_LINEUP_ORDER_CHANGED"]);
});

test("a manager moves a group with the keyboard, and the lineup offers no place deeper than four levels", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-tastatur",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Tastatur",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  const group = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Gruppe", order: 0 },
  });
  await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Mitglied", parentPositionId: group.id },
  });
  const levelOne = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Ebene 1", order: 1 },
  });
  const levelTwo = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Ebene 2", parentPositionId: levelOne.id },
  });
  const levelThree = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Ebene 3", parentPositionId: levelTwo.id },
  });
  await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Ebene 4",
      parentPositionId: levelThree.id,
    },
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  await waitForAppShellHydration(page);

  /**
   * The group has two levels, thus it fits into the first two levels only:
   * not into "Ebene 3" and not next to "Ebene 4"
   */
  const handle = positionHandle(page, "Gruppe");
  const narrations = await moveInTreeByKeyboard(handle, [
    TreeMoveKey.Down,
    TreeMoveKey.Down,
    TreeMoveKey.Down,
    TreeMoveKey.Down,
    TreeMoveKey.Down,
    TreeMoveKey.Up,
    TreeMoveKey.Up,
    TreeMoveKey.Up,
  ]);
  expect(narrations.slice(0, 5)).toEqual([
    expect.stringContaining('"Gruppe" ist jetzt am Anfang von "Ebene 1".'),
    expect.stringContaining('"Gruppe" ist jetzt am Anfang von "Ebene 2".'),
    expect.stringContaining('"Gruppe" ist jetzt hinter "Ebene 3".'),
    expect.stringContaining('"Gruppe" ist jetzt hinter "Ebene 2".'),
    expect.stringContaining('"Gruppe" ist jetzt hinter "Ebene 1".'),
  ]);
  await dropByKeyboard(handle);

  await expect
    .poll(() => dragNarration(page))
    .toContain('"Gruppe" am Anfang von "Ebene 2" abgelegt.');
  await expect
    .poll(() =>
      prisma.eventPosition.findUniqueOrThrow({
        where: { id: group.id },
        select: { parentPositionId: true },
      }),
    )
    .toEqual({ parentPositionId: levelTwo.id });
  await expect(handle).toBeFocused();
});

test("a manager copies a position from a lineup that they only read and pastes it into a group of their own event", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const reader = await createCitizen(prisma, {
    handle: "nur-leser",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const otherOrganizer = await createCitizen(prisma, {
    handle: "quellen-orga",
  });
  const source = await createAppEvent(prisma, {
    name: "Operation Quelle",
    createdById: otherOrganizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  const target = await createAppEvent(prisma, {
    name: "Operation Ziel",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  await prisma.eventPosition.create({
    data: { eventId: source.id, name: "Kopierter Posten", order: 0 },
  });
  const host = await prisma.eventPosition.create({
    data: { eventId: target.id, name: "Gastgeber", order: 0 },
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${source.id}/lineup`);
  await waitForAppShellHydration(page);
  await clickUntilVisible(
    page.getByTitle("Details öffnen"),
    page.getByRole("button", { name: "Posten kopieren" }),
  );
  await page.getByRole("button", { name: "Posten kopieren" }).click();
  await expect(page.getByText("„Kopierter Posten“ kopiert.")).toBeVisible();

  await page.goto(`/app/events/${target.id}/lineup`);
  await waitForAppShellHydration(page);

  const pasteLabel = "„Kopierter Posten“ einfügen";
  await clickUntilVisible(
    page.getByTitle("Details öffnen"),
    page.getByRole("button", { name: pasteLabel }),
  );
  await clickUntilVisible(
    page.getByRole("button", { name: pasteLabel }),
    page.getByRole("button", { name: "In diese Gruppe einfügen" }),
  );
  await expect(
    page.getByText("Aus einem anderen Event kopiert."),
  ).toBeVisible();
  await page.getByRole("button", { name: "In diese Gruppe einfügen" }).click();

  await expect
    .poll(() => lineupOf(prisma, target.id))
    .toEqual(["Gastgeber", "Kopierter Posten (untergeordnet)"]);
  const pasted = await prisma.eventPosition.findFirstOrThrow({
    where: { eventId: target.id, parentPositionId: host.id },
  });
  expect(pasted.name).toBe("Kopierter Posten");
  expect(await lineupOf(prisma, source.id)).toEqual(["Kopierter Posten"]);

  await expectAuditEvents(prisma, ["EVENT_POSITION_COPIED"]);

  /** A reader who manages no lineup has nothing to paste into */
  await signIn(reader.user);
  await page.goto(`/app/events/${source.id}/lineup`);
  await waitForAppShellHydration(page);
  await clickUntilVisible(
    page.getByTitle("Details öffnen"),
    page.getByTitle("Details schließen"),
  );
  await expect(
    page.getByRole("button", { name: "Posten kopieren" }),
  ).toHaveCount(0);
});

test("a manager can neither copy the lineup nor paste a position of a restricted event that they cannot see", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const stranger = await createCitizen(prisma, {
    handle: "geheim-orga",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const target = await createAppEvent(prisma, {
    name: "Operation Ziel",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  await createAppEvent(prisma, {
    name: "Operation Öffentlich",
    createdById: manager.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  /** No role can see it, thus only its creator can */
  const secretEvent = await createAppEvent(prisma, {
    name: "Operation Geheim",
    createdById: stranger.entity.id,
    lineupEnabled: true,
    visibility: EventVisibility.RESTRICTED,
    ...futureEvent(),
  });
  const secretPosition = await prisma.eventPosition.create({
    data: { eventId: secretEvent.id, name: "Geheimer Posten", order: 0 },
  });
  await prisma.eventPosition.create({
    data: { eventId: target.id, name: "Gastgeber", order: 0 },
  });
  /**
   * The refresh of the first visit (see the README) would undo the changed
   * field below.
   */
  await prisma.readMarker.create({
    data: { citizenId: manager.entity.id, eventId: target.id },
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${target.id}/lineup`);
  await waitForAppShellHydration(page);

  const copyDialog = modal(
    page,
    "Aufstellung aus einem anderen Event kopieren",
  );
  await clickUntilVisible(
    page.getByTitle("Aufstellung aus einem anderen Event kopieren"),
    copyDialog,
  );
  await copyDialog.getByLabel("Event", { exact: true }).fill("Operation");
  const publicOption = page.getByRole("option", {
    name: /Operation Öffentlich/,
  });
  await expect(publicOption).toBeVisible();
  await expect(
    page.getByRole("option", { name: /Operation Geheim/ }),
  ).toHaveCount(0);
  await publicOption.click();

  /** A request outside the picker */
  await copyDialog
    .locator('input[type="hidden"][name="sourceEventId"]')
    .evaluate((input, eventId) => {
      (input as HTMLInputElement).value = eventId;
    }, secretEvent.id);
  await copyDialog.getByRole("button", { name: "Kopieren" }).click();

  await expect(page.getByText(BAD_REQUEST_TEXT)).toBeVisible();
  expect(await lineupOf(prisma, target.id)).toEqual(["Gastgeber"]);

  /**
   * The clipboard of the lineup is in the local storage, thus the user can
   * write a position of a different event into it
   */
  await page.evaluate(
    (entry) => localStorage.setItem("lineup_clipboard", JSON.stringify(entry)),
    {
      positionId: secretPosition.id,
      positionName: secretPosition.name,
      container: { kind: EventContainerKind.Event, id: secretEvent.id },
      subtreeDepth: 1,
    },
  );
  await page.goto(`/app/events/${target.id}/lineup`);
  await waitForAppShellHydration(page);

  const pasteLabel = "„Geheimer Posten“ einfügen";
  await clickUntilVisible(
    page.getByTitle("Details öffnen"),
    page.getByRole("button", { name: pasteLabel }),
  );
  await clickUntilVisible(
    page.getByRole("button", { name: pasteLabel }),
    page.getByRole("button", { name: "In diese Gruppe einfügen" }),
  );
  await page.getByRole("button", { name: "In diese Gruppe einfügen" }).click();

  await expect(page.getByText("Event nicht gefunden")).toBeVisible();
  expect(await lineupOf(prisma, target.id)).toEqual(["Gastgeber"]);
});

test("the requirement check of a position ignores a deleted ship of the required variant, for the applicant and for the manager", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const organizer = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const applicant = await createCitizen(prisma, {
    handle: "posten-bewerber",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const { variant: requiredVariant } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Retaliator",
    variantName: "Retaliator Bomber",
  });
  const requiredShip = await prisma.ship.create({
    data: {
      ownerId: applicant.entity.id,
      variantId: requiredVariant.id,
      deletedAt: new Date(),
    },
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Voraussetzung",
    createdById: organizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  await createParticipant(prisma, {
    eventId: event.id,
    citizen: applicant,
    source: EventSource.APP,
  });
  await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Bomberpilot",
      requiredVariants: {
        create: { variantId: requiredVariant.id, order: 0 },
      },
    },
  });

  const applyButton = page.getByRole("button", { name: "Interesse anmelden" });
  const unmetRequirementHint = page
    .getByText("Du erfüllst nicht die Voraussetzungen für diesen Posten.")
    .first();
  const applicantChoice = async (sectionTitle: string) =>
    positionCitizenChoice(
      await openPositionCitizenModal(page, "Bomberpilot"),
      sectionTitle,
      "posten-bewerber",
    );

  /**
   * The hint opens on focus, which React renders at once, thus the later check
   * without a hint is sure.
   */
  await signIn(applicant.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  await clickUntilVisible(page.getByTitle("Details öffnen"), applyButton);
  await applyButton.focus();
  await expect(unmetRequirementHint).toBeVisible();

  await switchUser(organizer.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  const unmetChoice = await applicantChoice(
    "Alle Teilnehmer - Voraussetzungen nicht erfüllt",
  );
  await expect(unmetChoice).toContainText("Erforderliches Schiff fehlt");

  await prisma.ship.update({
    where: { id: requiredShip.id },
    data: { deletedAt: null },
  });

  await page.goto(`/app/events/${event.id}/lineup`);
  await expect(
    await applicantChoice("Alle Teilnehmer - Voraussetzungen erfüllt"),
  ).toHaveCount(1);

  /**
   * The lineup keeps the open positions in the local storage of the
   * browser, which the switch of the user keeps
   */
  await switchUser(applicant.user);
  await page.goto(`/app/events/${event.id}/lineup`);
  await expect(applyButton).toBeVisible();
  await applyButton.focus();
  await expect(unmetRequirementHint).toHaveCount(0);
});

test("a position requires all of its roles or one of them", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const pilotRole = await createRole(prisma, { name: "Pilot" });
  const medicRole = await createRole(prisma, { name: "Sanitäter" });
  const organizer = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: [
      ...LINEUP_PERMISSIONS,
      `otherRole;read;roleId=${pilotRole.id}`,
      `otherRole;read;roleId=${medicRole.id}`,
    ],
  });
  const applicant = await createCitizen(prisma, {
    handle: "posten-bewerber",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  await assignRole(prisma, applicant.entity, pilotRole);
  const event = await createAppEvent(prisma, {
    name: "Operation Rettung",
    createdById: organizer.entity.id,
    lineupEnabled: true,
    ...futureEvent(),
  });
  await createParticipant(prisma, {
    eventId: event.id,
    citizen: applicant,
    source: EventSource.APP,
  });

  const lineupUrl = `/app/events/${event.id}/lineup`;
  const findRequiredRoles = async () => {
    const position = await prisma.eventPosition.findFirst({
      where: { eventId: event.id },
      select: {
        requiredRoleMatch: true,
        requiredRoles: { select: { roleId: true } },
      },
    });

    return (
      position && {
        match: position.requiredRoleMatch,
        roleIds: position.requiredRoles.map(({ roleId }) => roleId).toSorted(),
      }
    );
  };
  const requiredRoleIds = [pilotRole.id, medicRole.id].toSorted();
  const applicantChoice = async (sectionTitle: string) =>
    positionCitizenChoice(
      await openPositionCitizenModal(page, "Rettungspilot"),
      sectionTitle,
      "posten-bewerber",
    );

  await signIn(organizer.user);
  await page.goto(lineupUrl);
  await waitForAppShellHydration(page);

  const createDialog = modal(page, "Posten hinzufügen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Posten hinzufügen" }).first(),
    createDialog,
  );
  await createDialog.getByLabel("Name").fill("Rettungspilot");
  await pickRoles(
    createDialog.getByRole("button", { name: "Rolle auswählen" }),
    ["Pilot", "Sanitäter"],
  );
  await createDialog
    .getByLabel("Der Citizen benötigt")
    .selectOption({ label: "Alle diese Rollen" });
  await createDialog
    .getByRole("button", { name: "Speichern", exact: true })
    .click();

  await expect
    .poll(findRequiredRoles)
    .toEqual({ match: EventPositionRoleMatch.ALL, roleIds: requiredRoleIds });

  await page.goto(lineupUrl);
  const unmetChoice = await applicantChoice(
    "Alle Teilnehmer - Voraussetzungen nicht erfüllt",
  );
  await expect(unmetChoice).toContainText("Fehlende Rolle:");
  await expect(unmetChoice.getByText("Sanitäter")).toBeVisible();
  await expect(unmetChoice.getByText("Pilot")).toHaveCount(0);

  const applyButton = page.getByRole("button", { name: "Interesse anmelden" });
  const unmetRequirementHint = page
    .getByText("Du erfüllst nicht die Voraussetzungen für diesen Posten.")
    .first();

  await switchUser(applicant.user);
  await page.goto(lineupUrl);
  await clickUntilVisible(page.getByTitle("Details öffnen"), applyButton);
  await expect(
    page.getByText("Erforderliche Rolle (alle diese Rollen)"),
  ).toBeVisible();
  await expect(page.getByText("Verborgene Rolle")).toHaveCount(2);
  await applyButton.focus();
  await expect(unmetRequirementHint).toBeVisible();

  await switchUser(organizer.user);
  await page.goto(lineupUrl);
  const editDialog = modal(page, "Posten bearbeiten");
  await clickUntilVisible(
    page.getByRole("button", { name: "Posten bearbeiten" }),
    editDialog,
  );
  await expect(rolePickerChips(editDialog)).toHaveText(["Pilot", "Sanitäter"]);
  await editDialog
    .getByLabel("Der Citizen benötigt")
    .selectOption({ label: "Eine dieser Rollen" });
  await editDialog
    .getByRole("button", { name: "Speichern", exact: true })
    .click();

  await expect
    .poll(findRequiredRoles)
    .toEqual({ match: EventPositionRoleMatch.ANY, roleIds: requiredRoleIds });

  await page.goto(lineupUrl);
  await expect(
    await applicantChoice("Alle Teilnehmer - Voraussetzungen erfüllt"),
  ).toHaveCount(1);

  await switchUser(applicant.user);
  await page.goto(lineupUrl);
  await expect(applyButton).toBeVisible();
  await applyButton.focus();
  await expect(unmetRequirementHint).toHaveCount(0);

  await expectAuditEvents(prisma, [
    "EVENT_POSITION_CREATED_V2",
    "EVENT_POSITION_UPDATED_V3",
  ]);
});

test("a manager does not learn who has a required role that the manager cannot see", async ({
  page,
  prisma,
  signIn,
}) => {
  const secretRole = await createRole(prisma, { name: "Geheimdienst" });
  const organizer = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const agent = await createCitizen(prisma, { handle: "geheimer-agent" });
  await assignRole(prisma, agent.entity, secretRole);
  const event = await createAppEvent(prisma, {
    name: "Operation Schatten",
    createdById: organizer.entity.id,
    ...futureEvent(),
  });
  await createParticipant(prisma, {
    eventId: event.id,
    citizen: agent,
    source: EventSource.APP,
  });
  await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Späher",
      requiredRoles: { create: { roleId: secretRole.id } },
    },
  });

  await signIn(organizer.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  const dialog = await openPositionCitizenModal(page, "Späher");
  const agentChoice = positionCitizenChoice(
    dialog,
    "Alle Teilnehmer - Voraussetzungen nicht erfüllt",
    "geheimer-agent",
  );
  await expect(agentChoice).toContainText("Fehlende Rolle:");
  await expect(agentChoice).toContainText("Verborgene Rolle");
  await expect(
    positionCitizenChoice(
      dialog,
      "Alle Teilnehmer - Voraussetzungen erfüllt",
      "geheimer-agent",
    ),
  ).toHaveCount(0);
});

test("a deleted participant is not a choice in the position picker", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const activeParticipant = await createCitizen(prisma, {
    handle: "aktiver-teilnehmer",
  });
  const deletedParticipant = await createCitizen(prisma, {
    handle: "geloeschter-teilnehmer",
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Abwesenheit",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  for (const participant of [activeParticipant, deletedParticipant]) {
    await createParticipant(prisma, {
      eventId: event.id,
      citizen: participant,
      source: EventSource.APP,
    });
  }
  await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Pilot",
      order: 0,
      applications: { create: { citizenId: deletedParticipant.entity.id } },
    },
  });
  await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Schütze",
      order: 1,
      citizenId: deletedParticipant.entity.id,
    },
  });
  await prisma.citizen.update({
    where: { id: deletedParticipant.entity.id },
    data: { deletedAt: new Date(), userId: null },
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  const pilotDialog = await openPositionCitizenModal(page, "Pilot");
  const pilotChoices = pilotDialog.getByRole("listitem");
  await expect(
    pilotChoices.filter({ hasText: "aktiver-teilnehmer" }),
  ).not.toHaveCount(0);
  await expect(
    pilotChoices.filter({ hasText: DELETED_CITIZEN_LABEL }),
  ).toHaveCount(0);
  await expect(pilotDialog.getByText("geloeschter-teilnehmer")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(pilotDialog).toBeHidden();

  await expect(
    page.getByRole("button", { name: "Citizen für Schütze:" }),
  ).toHaveText(DELETED_CITIZEN_LABEL);
  const gunnerDialog = await openPositionCitizenModal(page, "Schütze");
  await expect(gunnerDialog).toContainText(
    `Zugewiesen: ${DELETED_CITIZEN_LABEL}`,
  );
  await expect(
    gunnerDialog
      .getByRole("listitem")
      .filter({ hasText: DELETED_CITIZEN_LABEL }),
  ).toHaveCount(0);
  await expect(gunnerDialog.getByText("geloeschter-teilnehmer")).toHaveCount(0);
});

test("the popover of an alternative ship keeps the list of the alternatives open", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "posten-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const { variant: mantis } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Mantis",
    variantName: "Mantis",
  });
  const { variant: gladius } = await createVariant(prisma, {
    manufacturerName: "Aegis Dynamics",
    seriesName: "Gladius",
    variantName: "Gladius",
  });
  const event = await createAppEvent(prisma, {
    name: "Operation Alternativen",
    createdById: manager.entity.id,
    ...futureEvent(),
  });
  await prisma.eventPosition.create({
    data: {
      eventId: event.id,
      name: "Abfangjäger",
      requiredVariants: {
        create: [
          { variantId: mantis.id, order: 0 },
          { variantId: gladius.id, order: 1 },
        ],
      },
    },
  });

  await signIn(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  const alternatives = page.getByRole("dialog", { name: "Alternativen" });
  await hoverUntilVisible(
    page.getByRole("button", { name: /Mantis/ }),
    alternatives,
  );

  const variantPopover = page.getByRole("dialog", { name: "Schiffsdetails" });
  await alternatives.getByRole("link", { name: "Gladius" }).hover();
  await expect(variantPopover).toContainText("Aegis Dynamics");

  await variantPopover.hover();
  await expect(variantPopover).toBeVisible();
  await expect(alternatives).toBeVisible();
});
