import type { Locator, Page } from "@playwright/test";
import { createCitizen } from "../fixtures/factories";
import { waitForAppShellHydration } from "../fixtures/interactions";
import {
  REMOTE_CONTROL_PROGRAM_PERMISSION,
  SharingPopoverSection,
  sharingPopoverSection,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

/**
 * The entries come from the source (`changelog/entries/`), so the cases below
 * compare counts instead of naming single entries.
 */
const newEntryIndicators = (page: Page) => page.locator("[data-new-badge]");

const newMarkerButtons = (scope: Page | Locator) =>
  scope.getByRole("button", { name: "Neu – als gelesen markieren" });

/** Dwell time + flush debounce + server action, with headroom. */
const READ_ON_VIEW_TIMEOUT = 15_000;

/** Long before the first changelog entry, so every tracked entry is new */
const BEFORE_THE_FIRST_ENTRY = new Date("2020-01-01T00:00:00.000Z");

/**
 * A past quarter with many tracked entries. The newest quarter can hold only
 * untracked entries, which never carry an indicator, thus the cases below do
 * not use the redirect of `/app/changelog` to the newest quarter.
 */
const openChangelog = (page: Page) => page.goto("/app/changelog/2026-q3");

test("entries are marked as seen in view and keep their indicator", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "changelog-reader",
    emailVerified: BEFORE_THE_FIRST_ENTRY,
  });
  await signIn(citizen.user);

  await openChangelog(page);
  await expect(newEntryIndicators(page).first()).toBeVisible();
  const indicatorCount = await newEntryIndicators(page).count();

  const seenCount = () =>
    prisma.readMarker.count({
      where: {
        citizenId: citizen.entity.id,
        changelogEntryKey: { not: null },
      },
    });

  /**
   * One entry between the first indicators needs a permission this citizen
   * does not have, thus it is redacted and marked without ever carrying an
   * indicator. Scrolling to an entry further down makes sure that indicators
   * are marked as well — more than one seen entry can then only mean an entry
   * with an indicator.
   */
  await newEntryIndicators(page).nth(3).scrollIntoViewIfNeeded();
  await expect
    .poll(seenCount, { timeout: READ_ON_VIEW_TIMEOUT })
    .toBeGreaterThan(1);

  await expect(newEntryIndicators(page)).toHaveCount(indicatorCount);

  /**
   * The two counts do not subtract to each other: a redacted entry is marked as
   * well, but never carries an indicator.
   */
  await page.reload();
  await expect(newEntryIndicators(page).first()).toBeVisible();
  expect(await newEntryIndicators(page).count()).toBeLessThan(indicatorCount);
});

test("the marker of an entry marks it as read and removes its indicator at once", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "changelog-marker",
    emailVerified: BEFORE_THE_FIRST_ENTRY,
  });
  await signIn(citizen.user);

  await openChangelog(page);
  await waitForAppShellHydration(page);
  await expect(newEntryIndicators(page).first()).toBeVisible();
  const indicatorCount = await newEntryIndicators(page).count();

  // The last entry is out of view, thus it is not read yet and has its key
  const entry = page
    .locator("li[data-read-on-view-id]")
    .filter({ has: newMarkerButtons(page) })
    .last();
  const entryKey = await entry.getAttribute("data-read-on-view-id");
  await newMarkerButtons(entry).click();

  await expect(newEntryIndicators(page)).toHaveCount(indicatorCount - 1);
  await expect
    .poll(
      () =>
        prisma.readMarker.count({
          where: {
            citizenId: citizen.entity.id,
            changelogEntryKey: entryKey,
          },
        }),
      { timeout: READ_ON_VIEW_TIMEOUT },
    )
    .toBe(1);
});

test("entries published before the email confirmation are not new", async ({
  page,
  prisma,
  signIn,
}) => {
  const veteran = await createCitizen(prisma, {
    handle: "changelog-veteran",
    emailVerified: BEFORE_THE_FIRST_ENTRY,
  });
  const newcomer = await createCitizen(prisma, {
    handle: "changelog-newcomer",
    emailVerified: new Date(),
  });

  await signIn(newcomer.user);
  await openChangelog(page);
  await expect(page.getByRole("heading", { name: "Changelog" })).toBeVisible();
  const newcomerIndicators = await newEntryIndicators(page).count();

  await signIn(veteran.user);
  await openChangelog(page);
  await expect(newEntryIndicators(page).first()).toBeVisible();
  const veteranIndicators = await newEntryIndicators(page).count();

  expect(newcomerIndicators).toBeLessThan(veteranIndicators);
});

/**
 * `entries/2026-12-01-live-freigaben-und-verlaufsfreigaben.md`, the only entry
 * of its day. Only a viewer with the permission of the Remote Control Program
 * sees it.
 */
const GRANTS_ENTRY_TITLE = "Live-Freigaben und Verlaufsfreigaben";

const grantsEntryDay = (page: Page) =>
  page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "1. Dezember", exact: true }),
  });

test("an entry shows its kind, its apps, its image and its link to the sharing popover", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "changelog-sharer",
    permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
  });
  await signIn(citizen.user);

  await page.goto("/app/changelog/2026-q4");
  await waitForAppShellHydration(page);

  const entry = grantsEntryDay(page).getByRole("listitem");
  await expect(entry.getByText(GRANTS_ENTRY_TITLE)).toBeVisible();
  await expect(entry.getByText("Änderung", { exact: true })).toBeVisible();
  await expect(entry.getByText("Log Analyzer", { exact: true })).toBeVisible();

  const image = entry.locator("img");
  await expect(image).toBeVisible();
  // The image loads lazily: newer entries can push it below the viewport
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      image.evaluate(
        (element: HTMLImageElement) =>
          element.complete && element.naturalWidth > 0,
      ),
    )
    .toBe(true);

  await entry.getByRole("button", { name: "Freigaben", exact: true }).click();
  await expect(
    sharingPopoverSection(page, SharingPopoverSection.Grants),
  ).toBeVisible();
});

test("a viewer without the permission of an entry sees it redacted", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "changelog-outsider",
  });
  await signIn(citizen.user);

  await page.goto("/app/changelog/2026-q4");

  const entry = grantsEntryDay(page).getByRole("listitem");
  await expect(entry.getByText("Redacted", { exact: true })).toBeVisible();
  await expect(page.getByText(GRANTS_ENTRY_TITLE)).toHaveCount(0);
});
