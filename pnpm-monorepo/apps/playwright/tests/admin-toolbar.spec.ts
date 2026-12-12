import type { Page } from "@playwright/test";
import {
  getSettingFamilyKey,
  SeasonalEventKey,
  SettingFamily,
} from "@sam-monorepo/domain";
import { createCitizen, createUserWithoutCitizen } from "../fixtures/factories";
import {
  clickUntilVisible,
  FORBIDDEN_TEXT,
  pickFromSearch,
  themeRoot,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const toolbarButton = (page: Page) =>
  page.getByRole("button", { name: /^Admin tools/ });

const toolbarPanel = (page: Page) =>
  page.getByRole("dialog", { name: "Admin tools" });

/**
 * Each tool of the panel runs its action once and reloads the page, thus a
 * click in the panel needs no retry: the panel opens only after hydration.
 */
const openToolbar = (page: Page) =>
  clickUntilVisible(toolbarButton(page), toolbarPanel(page));

/** A preset only fills the date field, thus "Set date" applies it */
const applySeasonalPreset = async (page: Page, label: string) => {
  const panel = toolbarPanel(page);
  await panel.getByLabel("Preset").selectOption({ label });
  await panel.getByRole("button", { name: "Set date" }).click();
};

test("an admin's pages stay redacted until admin mode is enabled", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "systemadmin",
    admin: true,
  });

  await signIn(admin.user);
  await page.goto("/app/statistics");

  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();

  await openToolbar(page);
  await toolbarPanel(page)
    .getByRole("button", { name: "Enable admin" })
    .click();
  await expect(page.locator("#main-content iframe")).toBeVisible();
  await expect(page.getByText(FORBIDDEN_TEXT)).not.toBeVisible();
  await expect(toolbarButton(page)).toContainText("Admin mode");

  await openToolbar(page);
  await toolbarPanel(page)
    .getByRole("button", { name: "Disable admin" })
    .click();
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
  await expect(toolbarButton(page)).not.toContainText("Admin mode");
});

test("assuming users switches the effective citizen and names the admin in the system log", async ({
  page,
  prisma,
  signIn,
  enableAdminMode,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "systemadmin",
    admin: true,
  });
  const target = await createCitizen(prisma, { handle: "zielnutzer" });
  const targetWithoutClearance = await createUserWithoutCitizen(prisma, {
    name: "ohnefreigabe",
  });

  await signIn(admin.user);
  await enableAdminMode();
  await page.goto("/app/dashboard");

  await openToolbar(page);
  await pickFromSearch(
    page,
    toolbarPanel(page).getByRole("combobox", { name: "User" }),
    "zielnutzer",
  );

  await expect(page.getByText("Assuming zielnutzer")).toBeVisible();
  await expect(page.getByRole("heading", { name: "zielnutzer" })).toBeVisible();

  await page.goto("/app/statistics");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
  await expect(toolbarButton(page)).not.toContainText("Admin mode");

  await openToolbar(page);
  await pickFromSearch(
    page,
    toolbarPanel(page).getByRole("combobox", { name: "User" }),
    "ohnefreigabe",
  );
  await expect(page.getByText("Assuming ohnefreigabe")).toBeVisible();
  await expect(
    page.getByText("Bitte melde dich bei Human Resources"),
  ).toBeVisible();
  await expect(page).toHaveURL("/clearance");

  // The toolbar opens only after hydration, thus it proves that the exit can
  // react.
  await openToolbar(page);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Exit" }).click();
  await expect(page.getByText("Assuming ohnefreigabe")).not.toBeVisible();
  await openToolbar(page);
  await expect(
    toolbarPanel(page).getByRole("button", { name: "Enable admin" }),
  ).toBeVisible();

  // While assuming, every other event names the assumed user, thus these
  // must name the admin. The timestamps have millisecond precision only,
  // thus the assertion does not depend on the order.
  const where = {
    type: { in: ["ASSUME_USER_STARTED", "ASSUME_USER_ENDED"] },
  };
  await expect.poll(() => prisma.auditEvent.count({ where })).toBe(4);
  const events = await prisma.auditEvent.findMany({
    where,
    select: { type: true, createdById: true, data: true },
  });
  const firstUser = {
    assumedUserId: target.user.id,
    assumedUserName: "zielnutzer",
  };
  const secondUser = {
    assumedUserId: targetWithoutClearance.id,
    assumedUserName: "ohnefreigabe",
  };
  const expectedEvents = [
    { type: "ASSUME_USER_STARTED", data: firstUser },
    { type: "ASSUME_USER_ENDED", data: firstUser },
    { type: "ASSUME_USER_STARTED", data: secondUser },
    { type: "ASSUME_USER_ENDED", data: secondUser },
  ].map((event) => ({ ...event, createdById: admin.user.id }));

  expect(events).toHaveLength(expectedEvents.length);
  expect(events).toEqual(expect.arrayContaining(expectedEvents));
});

test("the seasonal theme tool sets and removes the date of the themes", async ({
  page,
  context,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "systemadmin",
    admin: true,
  });

  await signIn(admin.user);
  await page.goto("/app/account/profile");

  await openToolbar(page);
  await toolbarPanel(page)
    .getByLabel("Preset")
    .selectOption({ label: "Halloween greeting" });
  await expect(toolbarPanel(page).getByLabel("Date")).toHaveValue(/-10-31$/);
  await toolbarPanel(page).getByRole("button", { name: "Set date" }).click();
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "halloween",
  );
  await expect(toolbarButton(page)).toContainText("Halloween");

  await openToolbar(page);
  await toolbarPanel(page).getByLabel("Date").fill("2026-12-24");
  await toolbarPanel(page).getByRole("button", { name: "Set date" }).click();
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "christmas",
  );
  await expect(toolbarButton(page)).toContainText("Weihnachten 2026-12-24");

  await openToolbar(page);
  await applySeasonalPreset(page, "No theme");
  await expect(themeRoot(page)).toHaveCount(0);
  await expect(toolbarButton(page)).toContainText("No theme");

  // What "Auto" shows depends on the real date, thus the test checks only
  // that the override is gone
  await openToolbar(page);
  await toolbarPanel(page)
    .getByRole("button", { name: "Auto", exact: true })
    .click();
  await expect(toolbarButton(page)).not.toContainText("No theme");
  const cookies = await context.cookies();
  expect(cookies.map((cookie) => cookie.name)).not.toContain("seasonal-date");
});

test("the seasonal theme tool works while the admin assumes a user who switched the event off", async ({
  page,
  context,
  prisma,
  signIn,
  setSeasonalDate,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "systemadmin",
    admin: true,
  });
  const target = await createCitizen(prisma, { handle: "themenmuffel" });
  await prisma.setting.create({
    data: {
      citizenId: target.entity.id,
      key: getSettingFamilyKey(
        SettingFamily.SeasonalTheme,
        SeasonalEventKey.Halloween,
      ),
      value: false,
    },
  });

  await signIn(admin.user);
  await context.addCookies([
    {
      name: "assume_user",
      value: target.user.id,
      domain: "localhost",
      path: "/",
    },
  ]);
  await setSeasonalDate("2026-10-15");
  await page.goto("/app/account/profile");

  await expect(page.getByText("Assuming themenmuffel")).toBeVisible();
  await expect(themeRoot(page)).toHaveCount(0);

  await openToolbar(page);
  const panel = toolbarPanel(page);
  await expect(
    panel.getByText("Hidden: the viewer switched this event off."),
  ).toBeVisible();
  await expect(panel.getByRole("button", { name: "Enable admin" })).toHaveCount(
    0,
  );

  await applySeasonalPreset(page, "Weihnachten");
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "christmas",
  );
  await expect(page.getByText("Assuming themenmuffel")).toBeVisible();
});

test("an admin without a citizen searches users and enables admin mode in the toolbar on the clearance page, and admin mode opens the dashboard", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createUserWithoutCitizen(prisma, {
    name: "gateadmin",
    admin: true,
  });
  await createCitizen(prisma, { handle: "zielnutzer" });

  await signIn(admin);
  await page.goto("/app");
  await expect(
    page.getByText("Bitte melde dich bei Human Resources"),
  ).toBeVisible();
  await expect(page).toHaveURL("/clearance");

  await openToolbar(page);
  const panel = toolbarPanel(page);

  await panel.getByRole("combobox", { name: "User" }).fill("zielnutzer");
  await expect(page.getByRole("option", { name: "zielnutzer" })).toBeVisible();

  await panel.getByRole("button", { name: "Enable admin" }).click();
  await expect(toolbarButton(page)).toContainText("Admin mode");
  await expect(page).toHaveURL("/app/dashboard");
});

test("a user who is not an admin sets the cookies of the toolbar, but gets no toolbar, no list of users, no assumed user and no admin mode", async ({
  page,
  prisma,
  signIn,
  enableAdminMode,
}) => {
  const citizen = await createCitizen(prisma, { handle: "normalo" });
  const otherCitizen = await createCitizen(prisma, { handle: "anderer" });

  await signIn(citizen.user);
  await enableAdminMode();
  await page.context().addCookies([
    {
      name: "assume_user",
      value: otherCitizen.user.id,
      domain: "localhost",
      path: "/",
    },
  ]);
  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);

  await expect(page.getByRole("heading", { name: "normalo" })).toBeVisible();
  await expect(page.getByText("Assuming")).toHaveCount(0);
  await expect(toolbarButton(page)).toHaveCount(0);

  const response = await page.request.get("/api/trpc/users.getAssumableUsers");
  expect(response.status()).toBe(403);

  await page.goto("/app/statistics");
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();
});
