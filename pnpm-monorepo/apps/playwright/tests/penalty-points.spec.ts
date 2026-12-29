import type { Page } from "@playwright/test";
import { openAppCreateForm } from "../fixtures/app-create-menu";
import { expectAuditEvents } from "../fixtures/audit";
import { createCitizen, ONE_DAY_MS } from "../fixtures/factories";
import {
  clickUntilUrl,
  clickUntilVisible,
  DELETED_TEXT,
  modal,
  pickFromSearch,
  RESOURCE_NOT_FOUND_TEXT,
  SAVED_TEXT,
  sectionByHeading,
  toggleLabel,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const KEEPER_PERMISSIONS = [
  "penaltyEntry;read",
  "penaltyEntry;create",
  "penaltyEntry;delete",
  "citizen;read",
];

/** Only the visible copy of a streaming page (see the README) */
const emptyList = (page: Page) =>
  page.getByText("Noch keine Strafpunkte.").filter({ visible: true });

test("an entry is booked on a citizen, shows on their tab and is deleted again", async ({
  page,
  prisma,
  signIn,
}) => {
  const keeper = await createCitizen(prisma, {
    handle: "strafpunkt-verwalter",
    permissionStrings: KEEPER_PERMISSIONS,
  });
  const offender = await createCitizen(prisma, { handle: "delinquent" });

  await signIn(keeper.user);
  await page.goto("/app/penalty-points");
  await expect(emptyList(page)).toBeVisible();

  const createDialog = modal(page, "Neue Strafpunkte");
  await openAppCreateForm(page, "Strafpunkte", createDialog);

  await pickFromSearch(
    page,
    createDialog.getByRole("combobox", { name: "Citizen" }),
    "delinquent",
  );

  await createDialog.getByLabel("Strafpunkte").fill("3");
  await createDialog.getByLabel("Begründung").fill("Beschuss eines Members");
  await createDialog.getByRole("button", { name: "Speichern" }).click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  const entry = await prisma.penaltyEntry.findFirstOrThrow();
  expect(entry).toMatchObject({
    citizenId: offender.entity.id,
    createdById: keeper.entity.id,
    points: 3,
    reason: "Beschuss eines Members",
    expiresAt: null,
    deletedAt: null,
  });

  const entryRow = page.getByRole("row").filter({ hasText: "delinquent" });
  await expect(entryRow).toBeVisible();
  await expect(entryRow).toContainText("Beschuss eines Members");
  await expect(
    entryRow.getByRole("cell", { name: "3", exact: true }),
  ).toBeVisible();
  await expect(
    entryRow.getByRole("cell", { name: "-", exact: true }),
  ).toBeVisible();

  await page.goto(`/app/spynet/citizen/${offender.entity.id}/penalty-points`);
  const citizenTile = sectionByHeading(page, "Strafpunkte");
  await expect(citizenTile).toContainText("Beschuss eines Members");
  await expect(
    citizenTile.getByRole("columnheader", { name: "Citizen" }),
  ).toHaveCount(0);

  await page.goto("/app/penalty-points");
  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    entryRow.getByRole("button", { name: "Löschen" }),
    deleteDialog,
  );
  await expect(page.getByText("Strafpunkte löschen?")).toBeVisible();
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText(DELETED_TEXT)).toBeVisible();

  await expect
    .poll(async () => {
      const deleted = await prisma.penaltyEntry.findUniqueOrThrow({
        where: { id: entry.id },
        select: { deletedAt: true, deletedById: true },
      });
      return {
        deleted: deleted.deletedAt !== null,
        deletedById: deleted.deletedById,
      };
    })
    .toEqual({ deleted: true, deletedById: keeper.entity.id });

  await expect(emptyList(page)).toBeVisible();

  await page.goto("/app/penalty-points?status=deleted");
  await expect(
    page.getByRole("row").filter({ hasText: "delinquent" }),
  ).toBeVisible();

  await expectAuditEvents(prisma, [
    "PENALTY_ENTRY_CREATED",
    "PENALTY_ENTRY_DELETED",
  ]);
});

test("deleting an entry that a different tab deleted shows the error and the current list", async ({
  page,
  prisma,
  signIn,
}) => {
  const keeper = await createCitizen(prisma, {
    handle: "strafpunkt-verwalter",
    permissionStrings: KEEPER_PERMISSIONS,
  });
  const offender = await createCitizen(prisma, { handle: "delinquent" });
  const entry = await prisma.penaltyEntry.create({
    data: {
      citizenId: offender.entity.id,
      createdById: keeper.entity.id,
      points: 2,
      reason: "Doppelt gelöscht",
    },
  });

  await signIn(keeper.user);
  await page.goto("/app/penalty-points");
  const entryRow = page
    .getByRole("row")
    .filter({ hasText: "Doppelt gelöscht" });
  await expect(entryRow).toBeVisible();

  await prisma.penaltyEntry.update({
    where: { id: entry.id },
    data: { deletedAt: new Date(), deletedById: keeper.entity.id },
  });

  const deleteDialog = page.getByRole("alertdialog");
  await clickUntilVisible(
    entryRow.getByRole("button", { name: "Löschen" }),
    deleteDialog,
  );
  await deleteDialog.getByRole("button", { name: "Löschen" }).click();

  await expect(page.getByText(RESOURCE_NOT_FOUND_TEXT)).toBeVisible();
  await expect(emptyList(page)).toBeVisible();
});

test("the status filter separates the active entries from the expired ones", async ({
  page,
  prisma,
  signIn,
}) => {
  const keeper = await createCitizen(prisma, {
    handle: "strafpunkt-verwalter",
    permissionStrings: KEEPER_PERMISSIONS,
  });
  const offender = await createCitizen(prisma, { handle: "delinquent" });

  await prisma.penaltyEntry.createMany({
    data: [
      {
        citizenId: offender.entity.id,
        createdById: keeper.entity.id,
        points: 1,
        reason: "Noch offen",
        expiresAt: new Date(Date.now() + ONE_DAY_MS),
      },
      {
        citizenId: offender.entity.id,
        createdById: keeper.entity.id,
        points: 2,
        reason: "Schon verfallen",
        expiresAt: new Date(Date.now() - ONE_DAY_MS),
      },
    ],
  });

  await signIn(keeper.user);
  await page.goto("/app/penalty-points");

  const openRow = page.getByRole("row").filter({ hasText: "Noch offen" });
  const expiredRow = page
    .getByRole("row")
    .filter({ hasText: "Schon verfallen" });
  await expect(openRow).toBeVisible();
  await expect(expiredRow).toHaveCount(0);

  await clickUntilUrl(page, toggleLabel(page, "Abgelaufen"), /status=inactive/);
  await expect(expiredRow).toBeVisible();
  await expect(openRow).toHaveCount(0);
});
