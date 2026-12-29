import type { Locator, Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createCitizen, createOnSiteNotification } from "../fixtures/factories";
import { waitForAppShellHydration } from "../fixtures/interactions";
import {
  REMOTE_CONTROL_PROGRAM_PERMISSION,
  SharingPopoverSection,
  sharingPopoverSection,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";
import { monorepoRoot } from "../setup/stack";

/**
 * The entries come from the source (`packages/changelog/entries/`), so the cases below
 * compare counts instead of naming single entries.
 */
const newEntryIndicators = (page: Page) => page.locator("[data-new-badge]");

const newMarkerButtons = (scope: Page | Locator) =>
  scope.getByRole("button", { name: "Neu – als gelesen markieren" });

/** The server action, with headroom */
const READ_TIMEOUT = 15_000;

/** Long before the first changelog entry, so every tracked entry is new */
const BEFORE_THE_FIRST_ENTRY = new Date("2020-01-01T00:00:00.000Z");

/**
 * A past quarter with many tracked entries. The newest quarter can hold only
 * untracked entries, which never carry an indicator, thus the cases below do
 * not use the redirect of `/app/changelog` to the newest quarter.
 */
const openChangelog = (page: Page) => page.goto("/app/changelog/2026-q3");

const ENTRIES_DIRECTORY = path.join(
  monorepoRoot,
  "packages",
  "changelog",
  "entries",
);

/** The key of an entry is its file name, see `parseChangelogEntries()` */
const TRACKED_ENTRIES = readdirSync(ENTRIES_DIRECTORY)
  .map((fileName) => ({
    key: path.basename(fileName, ".md"),
    text: readFileSync(path.join(ENTRIES_DIRECTORY, fileName), {
      encoding: "utf8",
    }),
  }))
  .filter(({ text }) => /^tracked: true$/m.test(text))
  .map(({ key, text }) => {
    const [, resource, action] =
      /^requires_permission:\n {2}resource: (.+)\n {2}action: (.+)$/m.exec(
        text,
      ) ?? [];

    return {
      key,
      requiredPermission: resource ? `${resource};${action}` : null,
    };
  })
  .toSorted((first, second) => first.key.localeCompare(second.key));

const appsButtonDot = (page: Page) =>
  page.getByRole("button", { name: "Apps" }).locator("[data-unread-dot]");

/** Not the lists in the text of an entry */
const listedEntries = (page: Page) =>
  page.locator("#main-content article > ul > li");

test("only the marker of an entry marks it as read, and its indicator goes at once", async ({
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

  await newMarkerButtons(page).last().click();

  await expect(newEntryIndicators(page)).toHaveCount(indicatorCount - 1);
  await expect
    .poll(
      () =>
        prisma.readMarker.count({
          where: { citizenId: citizen.entity.id },
        }),
      { timeout: READ_TIMEOUT },
    )
    .toBe(1);

  // The read stays after a reload
  await page.reload();
  await expect(newEntryIndicators(page).first()).toBeVisible();
  await expect(newEntryIndicators(page)).toHaveCount(indicatorCount - 1);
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

test("the page Neu lists the new readable entries of all quarters, and its button marks them all as read", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "changelog-filter",
    emailVerified: BEFORE_THE_FIRST_ENTRY,
  });
  const readableEntries = TRACKED_ENTRIES.filter(
    (entry) => !entry.requiredPermission,
  );
  /**
   * The oldest and the newest readable entry stay new: their quarters differ.
   * The entries that need a permission stay unread, but they are never new for
   * this citizen.
   */
  const newKeys = [readableEntries.at(0)?.key, readableEntries.at(-1)?.key];
  await prisma.readMarker.createMany({
    data: readableEntries
      .filter((entry) => !newKeys.includes(entry.key))
      .map((entry) => ({
        citizenId: citizen.entity.id,
        changelogEntryKey: entry.key,
      })),
  });
  await signIn(citizen.user);

  await openChangelog(page);
  await waitForAppShellHydration(page);
  await page.getByRole("link", { name: "Neue Einträge", exact: true }).click();

  await expect(newEntryIndicators(page)).toHaveCount(2);
  await expect(listedEntries(page)).toHaveCount(2);
  await expect(page).toHaveURL("/app/changelog/neu");
  await expect(appsButtonDot(page)).toBeVisible();

  await newMarkerButtons(listedEntries(page).first()).click();
  await expect(listedEntries(page)).toHaveCount(1);

  await page
    .getByRole("button", { name: "Alle als gelesen markieren" })
    .click();
  await expect(
    page.locator("#main-content").getByText("Keine neuen Einträge."),
  ).toBeVisible();
  await expect(appsButtonDot(page)).toHaveCount(0);
  expect(
    await prisma.readMarker.count({ where: { citizenId: citizen.entity.id } }),
  ).toBe(readableEntries.length);
});

test("a notification opens its entry and marks it as read, and the page Neu also marks the other notifications as read", async ({
  page,
  prisma,
  signIn,
}) => {
  const citizen = await createCitizen(prisma, {
    handle: "changelog-notified",
    emailVerified: BEFORE_THE_FIRST_ENTRY,
  });
  // Not at the top of the page of its quarter
  const [entry, pushedEntry, otherEntry] = TRACKED_ENTRIES.filter(
    ({ key, requiredPermission }) =>
      key.startsWith("2026-08-") && !requiredPermission,
  );
  if (!entry || !pushedEntry || !otherEntry)
    throw new Error("The entries are missing");
  for (const { key } of [entry, pushedEntry, otherEntry])
    await createOnSiteNotification(prisma, {
      citizenId: citizen.entity.id,
      notificationType: "changelog_entry_published",
      payload: {
        changelogEntryKey: key,
        title: `Titel von ${key}`,
        kind: "new",
        date: key.slice(0, "YYYY-MM-DD".length),
      },
    });
  await signIn(citizen.user);

  await page.goto("/app/dashboard");
  await expect(page).toHaveTitle(/^\(3\)/);
  // The unread notifications open the notification center by itself
  await page
    .getByRole("dialog", { name: "Benachrichtigungen" })
    .getByRole("listitem")
    .filter({ hasText: `Titel von ${entry.key}` })
    .getByRole("link", { name: "Neue Funktion" })
    .click();

  const getEntryUrl = (key: string) =>
    `/app/changelog/2026-q3?entry=${key}#${key}`;
  const expectOpenedEntry = async (key: string) => {
    const listedEntry = page.locator(`[id="${key}"]`);
    await expect(newMarkerButtons(listedEntry)).toHaveCount(0);
    await expect(listedEntry).toBeInViewport();
  };
  await expect(page).toHaveURL(getEntryUrl(entry.key));
  await expect(page).toHaveTitle(/^\(2\)/);
  await expectOpenedEntry(entry.key);

  // A click on a web push only opens the address
  await page.goto(getEntryUrl(pushedEntry.key));
  await expect(page).toHaveTitle(/^\(1\)/);
  await expectOpenedEntry(pushedEntry.key);
  await expect(newEntryIndicators(page).first()).toBeAttached();

  await page.getByRole("link", { name: "Neue Einträge", exact: true }).click();
  await page
    .getByRole("button", { name: "Alle als gelesen markieren" })
    .click();
  await expect(page).toHaveTitle(/^[^(]/);
});

test("the public list for the notifications has each tracked entry with its permission", async ({
  request,
}) => {
  const response = await request.get("/api/changelog/tracked-entries");
  const { entries } = (await response.json()) as {
    entries: { key: string; required_permission: string | null }[];
  };

  expect(
    entries
      .map((entry) => ({
        key: entry.key,
        requiredPermission: entry.required_permission,
      }))
      .toSorted((first, second) => first.key.localeCompare(second.key)),
  ).toEqual(TRACKED_ENTRIES);
});
