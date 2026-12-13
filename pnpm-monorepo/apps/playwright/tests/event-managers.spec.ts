import type { Locator, Page } from "@playwright/test";
import {
  AccessGrantLevel,
  EventActivityType,
  EventVisibility,
} from "@sam-monorepo/database/client";
import {
  assignRole,
  createAppEvent,
  createCitizen,
  createRole,
  futureEvent,
} from "../fixtures/factories";
import {
  clickUntilUrl,
  clickUntilVisible,
  DELETED_TEXT,
  fillUntilValue,
  modal,
  pickFromSearch,
  pickRoles,
  SAVED_TEXT,
  sectionByHeading,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const MANAGER_PERMISSIONS = ["event;read", "citizen;read"];

const managerTile = (page: Page) => sectionByHeading(page, "Manager");

const organizerTransferButton = (page: Page) =>
  sectionByHeading(page, "Organisator").getByRole("button", {
    name: "Organisator übertragen",
  });

const activityRows = (page: Page, message: string) =>
  page.getByRole("row").filter({ hasText: message });

/**
 * The option click and the picker's state commit are not the same tick, so
 * the chip the pick produces is what says the selection landed.
 */
const pickCitizen = async (
  page: Page,
  dialog: Locator,
  combobox: Locator,
  handle: string,
) => {
  await pickFromSearch(page, combobox, handle);
  await expect(dialog.getByRole("link", { name: handle })).toBeVisible();
};

/**
 * The activity tab is a page segment of its own. The soft navigation gets it
 * from the server again (the stale time of dynamic pages is 0), thus the tab
 * cannot show if the action refreshed the page. The checks of the manager
 * tile before the navigation show this.
 */
const openActivityTab = (page: Page, eventId: string) =>
  clickUntilUrl(
    page,
    page.getByRole("link", { name: "Aktivität" }),
    new RegExp(`/app/events/${eventId}/activity$`),
  );

test("adding managers writes one feed entry for each of them, and the type filter of the activity shows only these entries", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, {
    handle: "manager-orga",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const first = await createCitizen(prisma, { handle: "neuer-manager-eins" });
  const second = await createCitizen(prisma, { handle: "neuer-manager-zwei" });
  const event = await createAppEvent(prisma, {
    name: "Operation Managerzuwachs",
    createdById: organizer.entity.id,
    ...futureEvent(),
  });
  await prisma.eventActivity.create({
    data: {
      eventId: event.id,
      type: EventActivityType.TITLE_UPDATED,
      citizenId: organizer.entity.id,
      payload: {
        previousName: "Operation Namenlos",
        newName: "Operation Managerzuwachs",
      },
    },
  });

  await signIn(organizer.user);
  await page.goto(`/app/events/${event.id}/participants`);

  const addModal = modal(page, "Manager hinzufügen");
  await clickUntilVisible(
    managerTile(page).getByTitle("Manager hinzufügen"),
    addModal,
  );
  const citizenSearch = addModal.getByRole("combobox", { name: "Citizens" });
  await pickCitizen(page, addModal, citizenSearch, "neuer-manager-eins");
  await pickCitizen(page, addModal, citizenSearch, "neuer-manager-zwei");
  await addModal.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  for (const handle of ["neuer-manager-eins", "neuer-manager-zwei"])
    await expect(
      managerTile(page).getByRole("link", { name: handle }),
    ).toBeVisible();

  const stored = await prisma.event.findUniqueOrThrow({
    where: { id: event.id },
    select: { managers: { select: { id: true } } },
  });
  expect(stored.managers.map((manager) => manager.id).toSorted()).toEqual(
    [first.entity.id, second.entity.id].toSorted(),
  );

  const activities = await prisma.eventActivity.findMany({
    where: { eventId: event.id, type: EventActivityType.MANAGER_ADDED },
  });
  expect(activities).toHaveLength(2);
  for (const activity of activities)
    expect(activity.citizenId).toBe(organizer.entity.id);
  expect(
    activities
      .map((activity) => (activity.payload as { citizenId: string }).citizenId)
      .toSorted(),
  ).toEqual([first.entity.id, second.entity.id].toSorted());

  await openActivityTab(page, event.id);
  const addedRow = activityRows(page, "Manager hinzugefügt").filter({
    hasText: "neuer-manager-eins",
  });
  await expect(addedRow).toBeVisible();
  await expect(addedRow).toContainText("manager-orga");
  await expect(activityRows(page, "Manager hinzugefügt")).toHaveCount(2);

  await page.goto(
    `/app/events/${event.id}/activity?type=${EventActivityType.MANAGER_ADDED}`,
  );
  await expect(activityRows(page, "Manager hinzugefügt")).toHaveCount(2);
  await expect(activityRows(page, "Titel von")).toHaveCount(0);

  await page.goto(
    `/app/events/${event.id}/activity?type=${EventActivityType.MANAGER_REMOVED}`,
  );
  await expect(
    page
      .locator("#main-content")
      .getByText("Keine Aktivität für diese Filter."),
  ).toBeVisible();
});

test("removing a manager writes a feed entry, and the actor filter of the activity shows it only for the remover", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, {
    handle: "abberufungs-orga",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const manager = await createCitizen(prisma, { handle: "alter-manager" });
  const event = await createAppEvent(prisma, {
    name: "Operation Managerabbau",
    createdById: organizer.entity.id,
    managerCitizenIds: [manager.entity.id],
    ...futureEvent(),
  });
  await prisma.eventActivity.create({
    data: {
      eventId: event.id,
      type: EventActivityType.PARTICIPATION_SIGNED_UP,
      citizenId: manager.entity.id,
      payload: { comment: null },
    },
  });

  await signIn(organizer.user);
  await page.goto(`/app/events/${event.id}/participants`);

  const managerLink = managerTile(page).getByRole("link", {
    name: "alter-manager",
  });
  await expect(managerLink).toBeVisible();

  const confirmDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    managerTile(page).getByTitle("Manager entfernen"),
    confirmDialog,
  );
  await confirmDialog.getByRole("button", { name: "Entfernen" }).click();

  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(managerLink).toBeHidden();

  const stored = await prisma.event.findUniqueOrThrow({
    where: { id: event.id },
    select: { managers: { select: { id: true } } },
  });
  expect(stored.managers).toHaveLength(0);

  const activity = await prisma.eventActivity.findFirstOrThrow({
    where: { eventId: event.id, type: EventActivityType.MANAGER_REMOVED },
  });
  expect(activity.citizenId).toBe(organizer.entity.id);
  expect(activity.payload).toMatchObject({ citizenId: manager.entity.id });

  await openActivityTab(page, event.id);
  const removedRow = activityRows(page, "Manager entfernt");
  await expect(removedRow).toContainText("alter-manager");
  await expect(removedRow).toContainText("abberufungs-orga");

  await page.goto(
    `/app/events/${event.id}/activity?actor=${organizer.entity.id}`,
  );
  await expect(activityRows(page, "Manager entfernt")).toHaveCount(1);
  await expect(activityRows(page, "Angemeldet")).toHaveCount(0);

  await page.goto(
    `/app/events/${event.id}/activity?actor=${manager.entity.id}`,
  );
  await expect(activityRows(page, "Angemeldet")).toHaveCount(1);
  await expect(activityRows(page, "Manager entfernt")).toHaveCount(0);
});

test("a role as manager gets an activity entry, stays a visibility role, lets its members change the event, and only the organizer may transfer it", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const managerRole = await createRole(prisma, { name: "Einsatzleitung" });
  const organizer = await createCitizen(prisma, {
    handle: "rollen-orga",
    permissionStrings: [
      ...MANAGER_PERMISSIONS,
      `otherRole;read;roleId=${managerRole.id}`,
    ],
  });
  const roleMember = await createCitizen(prisma, {
    handle: "einsatzleiterin",
    permissionStrings: MANAGER_PERMISSIONS,
  });
  await assignRole(prisma, roleMember.entity, managerRole);
  const event = await createAppEvent(prisma, {
    name: "Operation Staffelführung",
    createdById: organizer.entity.id,
    visibility: EventVisibility.RESTRICTED,
    visibilityRoleIds: [managerRole.id],
    ...futureEvent(),
  });

  await signIn(organizer.user);
  await page.goto(`/app/events/${event.id}/participants`);
  await expect(organizerTransferButton(page)).toBeVisible();

  const addModal = modal(page, "Manager hinzufügen");
  await clickUntilVisible(
    managerTile(page).getByTitle("Manager hinzufügen"),
    addModal,
  );
  await pickRoles(addModal.getByRole("button", { name: "Rolle auswählen" }), [
    managerRole.name,
  ]);
  await addModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(managerTile(page)).toContainText(managerRole.name);
  /** The visibility and the managers are separate grants of an event */
  await expect
    .poll(() =>
      prisma.accessGrant.findMany({
        where: { eventId: event.id, granteeRoleId: managerRole.id },
        select: { level: true },
        orderBy: { level: "asc" },
      }),
    )
    .toEqual([
      { level: AccessGrantLevel.view },
      { level: AccessGrantLevel.manage },
    ]);

  await openActivityTab(page, event.id);
  await expect(
    activityRows(page, "Manager hinzugefügt").filter({
      hasText: managerRole.name,
    }),
  ).toHaveCount(1);

  await page.goto(`/app/events/${event.id}/settings`);
  await expect(sectionByHeading(page, "Sichtbarkeit")).toContainText(
    managerRole.name,
  );

  await switchUser(roleMember.user);
  await page.goto(`/app/events/${event.id}/settings`);
  await fillUntilValue(page.getByLabel("Titel"), "Operation Staffelwechsel");
  await sectionByHeading(page, "Stammdaten")
    .getByRole("button", { name: "Speichern" })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect
    .poll(() => prisma.event.findUniqueOrThrow({ where: { id: event.id } }))
    .toMatchObject({ name: "Operation Staffelwechsel" });

  await page.goto(`/app/events/${event.id}/participants`);
  await expect(
    managerTile(page).getByTitle("Manager hinzufügen"),
  ).toBeVisible();
  await expect(
    sectionByHeading(page, "Organisator").getByRole("link", {
      name: "rollen-orga",
    }),
  ).toBeVisible();
  await expect(organizerTransferButton(page)).toHaveCount(0);
});
