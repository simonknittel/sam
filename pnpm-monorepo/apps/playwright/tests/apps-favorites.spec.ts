import type { Page } from "@playwright/test";
import { createCitizen } from "../fixtures/factories";
import { clickUntilVisible } from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const appsPopover = (page: Page) =>
  page.getByRole("dialog", { name: "Apps", exact: true });

const openAppsPopover = (page: Page) =>
  clickUntilVisible(
    page.getByRole("button", { name: "Apps" }),
    appsPopover(page).getByText("Featured", { exact: true }),
  );

const favoritesHeading = (page: Page) =>
  appsPopover(page).getByText("Favoriten", { exact: true });

const appLinks = (page: Page) =>
  appsPopover(page).getByRole("link", { name: "Dashboard", exact: true });

/**
 * The `has` locator is resolved against each list item, so it must not carry
 * the popover scope of appLinks().
 */
const appTile = (page: Page) =>
  appsPopover(page)
    .getByRole("listitem")
    .filter({
      has: page.getByRole("link", { name: "Dashboard", exact: true }),
    });

test("a citizen stars an app in the Apps popover, the favorites section keeps it after a reload, and removing the star empties the section", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, { handle: "favoriten-nutzer" });
  await signIn(citizen.user);

  await page.goto("/app");
  await openAppsPopover(page);

  await expect(favoritesHeading(page)).toHaveCount(0);
  await expect(appLinks(page)).toHaveCount(1);

  // The star is revealed by hovering the tile the link belongs to
  const tile = appTile(page);
  await tile.hover();
  await tile
    .getByRole("button", { name: "Dashboard als Favorit speichern" })
    .click();

  await expect(favoritesHeading(page)).toBeVisible();
  await expect(appLinks(page)).toHaveCount(2);

  // The star flips optimistically — reloading before the action has landed
  // would abort it
  await expect
    .poll(() =>
      prisma.favorite.count({
        where: { citizenId: citizen.entity.id, appKey: { not: null } },
      }),
    )
    .toBe(1);

  await page.reload();
  await openAppsPopover(page);

  await expect(favoritesHeading(page)).toBeVisible();
  await expect(appLinks(page)).toHaveCount(2);

  await appsPopover(page)
    .getByRole("button", { name: "Dashboard aus den Favoriten entfernen" })
    .first()
    .click();

  await expect(favoritesHeading(page)).toHaveCount(0);
  await expect(appLinks(page)).toHaveCount(1);
  await expect
    .poll(() =>
      prisma.favorite.count({
        where: { citizenId: citizen.entity.id, appKey: { not: null } },
      }),
    )
    .toBe(0);
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the mobile flyout marks the app of the current page", async ({
    page,
    prisma,
    signIn,
  }) => {
    const citizen = await createCitizen(prisma, { handle: "mobile-apps" });
    await signIn(citizen.user);

    const actionBar = page.locator("nav");
    const currentLinks = actionBar.locator("a[aria-current]");
    const openFlyout = () =>
      clickUntilVisible(
        actionBar.getByRole("button", { name: "Apps" }),
        actionBar.getByText("Featured", { exact: true }),
      );

    await page.goto("/app/dashboard");
    await openFlyout();
    await expect(currentLinks).toHaveCount(1);
    await expect(currentLinks).toHaveAccessibleName("Dashboard");
    await expect(currentLinks).toHaveAttribute("aria-current", "page");

    await page.goto("/app/account/profile");
    await openFlyout();
    await expect(currentLinks).toHaveCount(1);
    await expect(currentLinks).toHaveAccessibleName("Account");
    await expect(currentLinks).toHaveAttribute("aria-current", "true");
  });
});
