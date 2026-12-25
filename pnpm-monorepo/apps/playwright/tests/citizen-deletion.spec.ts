import type { Locator, Page } from "@playwright/test";
import {
  EventSource,
  OrganizationMembershipType,
  OrganizationMembershipVisibility,
} from "@sam-monorepo/database/client";
import { expectAuditEvents } from "../fixtures/audit";
import {
  createAppEvent,
  createCitizen,
  createParticipant,
  createSilcTransaction,
  futureEvent,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  DELETED_TEXT,
  fillUntilVisible,
  modal,
  NOT_FOUND_TEXT,
  sectionByHeading,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const DELETED_CITIZEN_LABEL = "Gelöschter Citizen";

/**
 * A new page load for each search, see searchInTile in spynet-search.spec.ts
 */
const searchInTile = async (page: Page, query: string, reaction: Locator) => {
  await page.goto("/app/dashboard");
  await fillUntilVisible(
    page.getByRole("combobox", { name: "Spynet durchsuchen" }),
    query,
    reaction,
  );
};

const searchHitOf = (page: Page, citizenId: string) =>
  page
    .getByRole("listbox")
    .getByRole("option")
    .filter({ hasText: `Internal ID: ${citizenId}` });

test("a deleted citizen leaves the lists and its records name it as deleted", async ({
  page,
  prisma,
  signIn,
  switchUser,
  synchronizeSearchIndex,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "spynet-admin",
    permissionStrings: [
      "citizen;read",
      "citizen;delete",
      "spynetCitizen;read",
      "event;read",
      "penaltyEntry;read",
      "silcTransactionOfOtherCitizen;read",
      "organization;read",
      "organizationMembership;read",
    ],
  });
  const target = await createCitizen(prisma, { handle: "verschwinder" });
  const event = await createAppEvent(prisma, {
    name: "Abschiedsflug",
    createdById: admin.entity.id,
    ...futureEvent(),
  });
  await createParticipant(prisma, {
    eventId: event.id,
    citizen: target,
    source: EventSource.APP,
  });
  await prisma.penaltyEntry.create({
    data: {
      citizenId: admin.entity.id,
      createdById: target.entity.id,
      points: 2,
      reason: "Strafe für Drängeln",
    },
  });
  await createSilcTransaction(prisma, {
    receiverId: target.entity.id,
    value: 7,
    description: "Sold für den Probeflug",
    createdById: admin.entity.id,
  });
  await prisma.citizenLog.create({
    data: {
      citizenId: target.entity.id,
      type: "spectrum-id",
      content: "ABSCHIED",
    },
  });
  const organization = await prisma.organization.create({
    data: {
      name: "Abschiedsgilde",
      spectrumId: "ABSCHIEDSGILDE",
      createdById: admin.entity.id,
      activeMemberships: {
        create: {
          citizenId: target.entity.id,
          type: OrganizationMembershipType.MAIN,
          visibility: OrganizationMembershipVisibility.PUBLIC,
        },
      },
    },
  });

  await synchronizeSearchIndex();
  await signIn(admin.user);

  await searchInTile(page, "verschwinder", searchHitOf(page, target.entity.id));

  await page.goto(`/app/spynet/citizen/${target.entity.id}`);

  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    page.getByRole("button", { name: "Löschen" }),
    deleteDialog,
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();

  await expect
    .poll(async () =>
      prisma.citizen.findUniqueOrThrow({
        where: { id: target.entity.id },
        select: { deletedAt: true, userId: true },
      }),
    )
    .toMatchObject({ deletedAt: expect.any(Date), userId: null });
  expect(
    await prisma.eventParticipant.count({
      where: { citizenId: target.entity.id },
    }),
  ).toBe(1);
  expect(
    await prisma.citizenLog.count({ where: { citizenId: target.entity.id } }),
  ).toBe(1);
  expect(
    await prisma.activeOrganizationMembership.count({
      where: { citizenId: target.entity.id },
    }),
  ).toBe(1);
  expect(
    await prisma.user.findUniqueOrThrow({
      where: { id: target.user.id },
      select: { name: true },
    }),
  ).toEqual({ name: DELETED_CITIZEN_LABEL });
  await expectAuditEvents(prisma, ["CITIZEN_DELETED"]);

  await page.goto("/app/spynet/citizen");
  const rows = page.getByRole("row");
  await expect(rows.filter({ hasText: "spynet-admin" })).toBeVisible();
  await expect(rows.filter({ hasText: "verschwinder" })).toHaveCount(0);

  await page.goto(`/app/spynet/organization/${organization.id}`);
  await expect(sectionByHeading(page, "Mitglieder (0)")).toBeVisible();

  await page.goto(`/app/spynet/citizen/${target.entity.id}`);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();

  // The search index still contains the citizen
  await searchInTile(page, "verschwinder", page.getByText("Keine Ergebnisse"));

  await page.goto(`/app/events/${event.id}/participants`);
  await expect(page.getByText(DELETED_CITIZEN_LABEL)).toBeVisible();
  await expect(page.getByText("verschwinder")).toHaveCount(0);

  await page.goto("/app/penalty-points");
  const penaltyRow = page
    .getByRole("row")
    .filter({ hasText: "Strafe für Drängeln" });
  await expect(penaltyRow).toBeVisible();
  await expect(
    penaltyRow.getByRole("link", { name: "spynet-admin" }),
  ).toBeVisible();
  await expect(penaltyRow.getByText(DELETED_CITIZEN_LABEL)).toBeVisible();
  await expect(
    penaltyRow.getByRole("link", { name: DELETED_CITIZEN_LABEL }),
  ).toHaveCount(0);
  await expect(penaltyRow.getByText("verschwinder")).toHaveCount(0);

  await page.goto("/app/silc/transactions");
  const transactionRow = page
    .getByRole("row")
    .filter({ hasText: "Sold für den Probeflug" });
  await expect(transactionRow).toBeVisible();
  await expect(
    transactionRow.getByRole("link", { name: "spynet-admin" }),
  ).toBeVisible();
  await expect(transactionRow.getByText(DELETED_CITIZEN_LABEL)).toBeVisible();
  await expect(
    transactionRow.getByRole("link", { name: DELETED_CITIZEN_LABEL }),
  ).toHaveCount(0);
  await expect(transactionRow.getByText("verschwinder")).toHaveCount(0);

  await switchUser(target.user);
  await page.goto("/app/dashboard");
  await expect(page).toHaveURL("/clearance");
});

test("the delete in the citizen table removes the row without a reload", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "tabellen-admin",
    permissionStrings: ["citizen;read", "citizen;delete", "spynetCitizen;read"],
  });
  const target = await createCitizen(prisma, { handle: "tabellen-ziel" });

  await signIn(admin.user);
  await page.goto("/app/spynet/citizen");

  const rows = page.getByRole("row");
  const targetRow = rows.filter({ hasText: "tabellen-ziel" });
  await expect(targetRow).toBeVisible();

  /** A marker on `window` survives only when the page does not load again */
  await page.evaluate(() => {
    Object.assign(window, { withoutReloadMarker: true });
  });

  const deleteButton = page
    .getByRole("dialog", { name: "Aktionen" })
    .getByRole("button", { name: "Löschen", exact: true });
  await clickUntilVisible(
    targetRow.getByRole("button", { name: "Aktionen" }),
    deleteButton,
  );
  await deleteButton.click();

  const deleteDialog = page.getByRole("alertdialog", {
    name: "Citizen löschen?",
  });
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();

  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(targetRow).toHaveCount(0);
  await expect(rows.filter({ hasText: "tabellen-admin" })).toBeVisible();
  expect(await page.evaluate(() => "withoutReloadMarker" in window)).toBe(true);

  await expect
    .poll(async () => {
      const deleted = await prisma.citizen.findUniqueOrThrow({
        where: { id: target.entity.id },
        select: { deletedAt: true },
      });
      return deleted.deletedAt;
    })
    .not.toBeNull();
});

test("a citizen can be added again with the Spectrum ID of a deleted one", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "spynet-anleger",
    permissionStrings: ["citizen;create", "citizen;read"],
  });
  const deleted = await prisma.citizen.create({
    data: {
      spectrumId: "RUECKKEHRER",
      deletedAt: new Date(),
      logs: { create: { type: "spectrum-id", content: "RUECKKEHRER" } },
    },
  });

  await signIn(admin.user);
  await page.goto("/app/spynet");

  const createDialog = modal(page, "Neuer Citizen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Citizen" }),
    createDialog,
  );
  await createDialog.getByLabel("Spectrum ID").fill("RUECKKEHRER");
  await createDialog.getByRole("button", { name: "Anlegen" }).click();

  await expect(page).toHaveURL(/\/app\/spynet\/citizen\/[a-z0-9]+$/);
  expect(page.url()).not.toContain(deleted.id);
  await expect(page.getByText(NOT_FOUND_TEXT)).toHaveCount(0);
  expect(
    await prisma.citizen.count({
      where: { spectrumId: "RUECKKEHRER", deletedAt: null },
    }),
  ).toBe(1);
});
