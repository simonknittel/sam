import { createCitizen } from "../fixtures/factories";
import { themeRoot } from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

test("the Christmas theme dresses the app during its range only, New Year starts on December 31, and the banner greets on the dashboard on a greeting day only", async ({
  page,
  prisma,
  signIn,
  setSeasonalDate,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "weihnachts-besucher",
  });
  await signIn(citizen.user);

  const banner = page.locator("[data-seasonal-banner]");

  await setSeasonalDate("2026-12-15");
  await page.goto("/app/dashboard");
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "christmas",
  );
  // The theme is there, thus the missing banner is no missing page
  await expect(banner).toHaveCount(0);

  await setSeasonalDate("2026-12-24");
  await page.goto("/app/dashboard");
  await expect(banner).toBeVisible();

  await setSeasonalDate("2026-12-09");
  await page.goto("/app/dashboard");
  // The page must be there, else the missing theme proves nothing
  await expect(
    page.getByRole("heading", { name: "Mein Profil" }),
  ).toBeVisible();
  await expect(themeRoot(page)).toHaveCount(0);

  await setSeasonalDate("2026-12-31");
  await page.goto("/app/dashboard");
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "new-year",
  );
  await expect(banner).toBeVisible();
});

test("the login page wears the theme of the day", async ({
  page,
  setSeasonalDate,
}) => {
  await setSeasonalDate("2026-10-15");
  await page.goto("/");

  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "halloween",
  );
});
