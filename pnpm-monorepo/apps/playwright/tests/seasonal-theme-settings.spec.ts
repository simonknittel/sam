import type { Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  getSettingFamilyKey,
  SeasonalEventKey,
  SettingFamily,
} from "@sam-monorepo/domain";
import { expectAuditEvents } from "../fixtures/audit";
import { createCitizen, createUserWithoutCitizen } from "../fixtures/factories";
import {
  clickUntilUrl,
  NOT_FOUND_TEXT,
  SAVED_TEXT,
  sectionByHeading,
  themeRoot,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import {
  holdServerActions,
  isServerActionRequest,
  recordServerActions,
} from "../fixtures/server-actions";
import { findSwitchedOffMembers } from "../fixtures/settings";
import { expect, test } from "../fixtures/test";

const HALLOWEEN_DATE = "2026-10-15";

/** Milliseconds, `SAVE_DEBOUNCE_DURATION` of SettingSwitchesForm.tsx */
const SAVE_DEBOUNCE_DURATION = 1_000;

const APPEARANCE_PAGE = "/app/account/appearance";

const SEASONAL_EVENT_SWITCHES = [
  {
    title: "Halloween",
    rangeLabel: "1. bis 31. Oktober",
  },
  {
    title: "Weihnachten",
    rangeLabel: "10. bis 26. Dezember",
  },
  {
    title: "Neujahr",
    rangeLabel: "31. Dezember bis 1. Januar",
  },
] as const;

/** The checkbox has the setting key as its name */
const eventCheckbox = (page: Page, eventKey: SeasonalEventKey) =>
  page.locator(
    `input[name="${getSettingFamilyKey(SettingFamily.SeasonalTheme, eventKey)}"]`,
  );

const toggleEvent = (page: Page, eventKey: SeasonalEventKey) =>
  toggleLabel(page, eventCheckbox(page, eventKey)).click();

const switchedOffEvents = (prisma: PrismaClient, citizenId: string) =>
  findSwitchedOffMembers(prisma, SettingFamily.SeasonalTheme, { citizenId });

test("the appearance page offers a switch for every seasonal event, switching the active event off strips its theme, and switching it on restores it", async ({
  page,
  prisma,
  signIn,
  setSeasonalDate,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "darstellungs-schalter",
  });
  await signIn(citizen.user);
  await setSeasonalDate(HALLOWEEN_DATE);

  await page.goto("/app/account");
  const appearanceLink = page.getByRole("link", { name: "Darstellung" });
  await expect(appearanceLink).toBeVisible();
  await clickUntilUrl(page, appearanceLink, APPEARANCE_PAGE);

  const tile = sectionByHeading(page, "Saisonale Events");
  for (const { title, rangeLabel } of SEASONAL_EVENT_SWITCHES) {
    await expect(tile.getByText(rangeLabel)).toBeVisible();
    await expect(tile.getByRole("checkbox", { name: title })).toBeChecked();
  }
  expect(await switchedOffEvents(prisma, citizen.entity.id)).toEqual([]);

  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "halloween",
  );
  await waitForAppShellHydration(page);

  await toggleEvent(page, SeasonalEventKey.Christmas);
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(
    eventCheckbox(page, SeasonalEventKey.Christmas),
  ).not.toBeChecked();
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "halloween",
  );

  /**
   * The theme root lives in the layout of the app, and the action calls
   * `refresh()`: the answer of the action carries the shell without the
   * theme, thus the assertion stays in the same page life. A reload could
   * not tell a refreshed layout from a fresh request.
   */
  await toggleEvent(page, SeasonalEventKey.Halloween);
  await expect(themeRoot(page)).toHaveCount(0);
  await expect(
    eventCheckbox(page, SeasonalEventKey.Halloween),
  ).not.toBeChecked();

  await toggleEvent(page, SeasonalEventKey.Halloween);
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "halloween",
  );
  await expect(eventCheckbox(page, SeasonalEventKey.Halloween)).toBeChecked();

  await page.goto(APPEARANCE_PAGE);
  await expect(themeRoot(page)).toHaveAttribute(
    "data-seasonal-event",
    "halloween",
  );
  await expect(
    eventCheckbox(page, SeasonalEventKey.Christmas),
  ).not.toBeChecked();
  await expect(eventCheckbox(page, SeasonalEventKey.Halloween)).toBeChecked();
  await expect(eventCheckbox(page, SeasonalEventKey.NewYear)).toBeChecked();

  expect(await switchedOffEvents(prisma, citizen.entity.id)).toEqual([
    "christmas",
  ]);

  await expectAuditEvents(prisma, ["SETTING_UPDATED"]);
});

test("a switch toggled while the save of another switch runs is saved too", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "darstellungs-nachzuegler",
  });
  await signIn(citizen.user);

  await page.goto(APPEARANCE_PAGE);
  await waitForAppShellHydration(page);

  const releaseSaves = await holdServerActions(page, APPEARANCE_PAGE);
  const firstSave = page.waitForRequest((request) =>
    isServerActionRequest(request, APPEARANCE_PAGE),
  );
  await toggleEvent(page, SeasonalEventKey.Christmas);
  await firstSave;

  /**
   * The answer of the first save renders the form again. That render must
   * keep the save of the second switch, which waits for the debounce.
   */
  await toggleEvent(page, SeasonalEventKey.NewYear);
  releaseSaves();

  await expect
    .poll(() => switchedOffEvents(prisma, citizen.entity.id))
    .toEqual(["christmas", "new-year"]);
});

test("switches toggled within the debounce share one save", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "darstellungs-sammler",
  });
  await signIn(citizen.user);

  await page.clock.install();
  await page.goto(APPEARANCE_PAGE);
  await waitForAppShellHydration(page);

  /** The paused clock keeps all toggles in one debounce, also under load */
  await page.clock.pauseAt(Date.now() + 1_000);
  const saves = recordServerActions(page, APPEARANCE_PAGE);
  for (const eventKey of [
    SeasonalEventKey.Halloween,
    SeasonalEventKey.Christmas,
    SeasonalEventKey.NewYear,
  ])
    await toggleEvent(page, eventKey);
  await page.clock.runFor(SAVE_DEBOUNCE_DURATION);

  await expect
    .poll(() => switchedOffEvents(prisma, citizen.entity.id))
    .toEqual(["christmas", "halloween", "new-year"]);
  expect(saves).toHaveLength(1);
});

test("a switch toggled right before a navigation is still saved", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "darstellungs-wechsler",
  });
  await signIn(citizen.user);

  await page.goto(APPEARANCE_PAGE);
  await waitForAppShellHydration(page);

  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));

  /** The navigation removes the form before the debounce ends */
  await toggleEvent(page, SeasonalEventKey.Christmas);
  await page.getByRole("link", { name: "Sitzungen" }).click();
  await expect(page).toHaveURL("/app/account/sessions");

  await expect
    .poll(() => switchedOffEvents(prisma, citizen.entity.id))
    .toEqual(["christmas"]);
  expect(pageErrors).toEqual([]);
});

test("a viewer without a citizen has no appearance page", async ({
  page,
  prisma,
  signIn,
  enableAdminMode,
}) => {
  const user = await createUserWithoutCitizen(prisma, {
    name: "ohne-citizen-darstellung",
    admin: true,
  });
  await signIn(user);
  await enableAdminMode();

  /**
   * The sessions need no citizen, unlike the profile, the notifications and
   * the appearance. The navigation of the account renders there, thus the
   * missing entry shows.
   */
  await page.goto("/app/account/sessions");
  await expect(page.getByRole("link", { name: "Sitzungen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Darstellung" })).toHaveCount(0);

  await page.goto(APPEARANCE_PAGE);
  await expect(page.getByText(NOT_FOUND_TEXT)).toBeVisible();
});
