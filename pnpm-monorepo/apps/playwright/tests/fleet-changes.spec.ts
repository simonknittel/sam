import {
  createCitizen,
  createVariant,
  ONE_DAY_MS,
} from "../fixtures/factories";
import { expect, test } from "../fixtures/test";

test("the ship change log lists creations and deletions and filters between them", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "flotten-pruefer",
    permissionStrings: ["otherShips;read"],
  });
  const owner = await createCitizen(prisma, { handle: "schiffs-besitzer" });
  const { variant } = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
  });

  await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      name: "Sternenfaust",
      createdAt: new Date(Date.now() - 2 * ONE_DAY_MS),
    },
  });
  await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      name: "Sternenhammer",
      createdAt: new Date(Date.now() - 2 * ONE_DAY_MS),
      deletedAt: new Date(Date.now() - ONE_DAY_MS),
    },
  });
  /** A ship without a known creation date has no row in the log */
  await prisma.ship.create({
    data: {
      ownerId: owner.entity.id,
      variantId: variant.id,
      name: "Altbestand",
      createdAt: null,
    },
  });

  await signIn(viewer.user);
  await page.goto("/app/fleet/changes");

  /**
   * A deleted ship shows up as its deletion only — the creation stream
   * lists the ships that are still around.
   */
  const createdRows = page.getByRole("row").filter({ hasText: "Erstellt" });
  const deletedRows = page.getByRole("row").filter({ hasText: "Gelöscht" });
  await expect(createdRows).toHaveCount(1);
  await expect(deletedRows).toHaveCount(1);
  await expect(
    page.getByRole("row").filter({ hasText: "Sternenfaust" }),
  ).toContainText("Polaris");
  await expect(
    page.getByRole("row").filter({ hasText: "Altbestand" }),
  ).toHaveCount(0);

  await page.goto("/app/fleet/changes?changeType=deletion");
  await expect(deletedRows).toHaveCount(1);
  await expect(createdRows).toHaveCount(0);
  await expect(
    page.getByRole("row").filter({ hasText: "Sternenfaust" }),
  ).toHaveCount(0);

  await page.goto("/app/fleet/changes?changeType=creation");
  await expect(createdRows).toHaveCount(1);
  await expect(deletedRows).toHaveCount(0);
  await expect(
    page.getByRole("row").filter({ hasText: "Sternenfaust" }),
  ).toBeVisible();
});
