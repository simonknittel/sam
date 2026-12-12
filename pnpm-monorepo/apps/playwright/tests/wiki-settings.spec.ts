import type { Page } from "@playwright/test";
import {
  getSettingFamilyKey,
  SettingFamily,
  SettingKey,
  WikiPageLinkKey,
  WikiPageVisibilityChoice,
} from "@sam-monorepo/domain";
import { expectAuditEvents } from "../fixtures/audit";
import {
  createCitizen,
  createWikiPage,
  setWikiFeaturedPages,
  wikiDocument,
  wikiEmbed,
  wikiParagraph,
} from "../fixtures/factories";
import {
  collectHydrationErrors,
  SAVED_TEXT,
  sectionByHeading,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { findAdminSettingValue } from "../fixtures/settings";
import {
  dragNarration,
  sortByKeyboard,
  sortByMouse,
  sortByTouch,
} from "../fixtures/sortable-list";
import { expect, test } from "../fixtures/test";

const SUPPORT_LINK_SETTING_KEY = getSettingFamilyKey(
  SettingFamily.WikiPageLink,
  WikiPageLinkKey.Support,
);

test("the settings curate the featured pages, the dashboard page and the support link", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });
  const featured = await createWikiPage(prisma, {
    title: "Einsteigerguide",
    visibility: WikiPageVisibilityChoice.Public,
  });
  const dashboard = await createWikiPage(prisma, {
    title: "Ankündigungen",
    visibility: WikiPageVisibilityChoice.Public,
    content: wikiDocument(wikiParagraph("Wichtige Neuigkeiten.")),
  });
  const support = await createWikiPage(prisma, {
    title: "Hilfe",
    visibility: WikiPageVisibilityChoice.Public,
  });

  await signIn(manager.user);
  await page.goto("/app/wiki/settings");
  await waitForAppShellHydration(page);

  const featuredTile = sectionByHeading(page, "Featured Seiten");
  await featuredTile
    .getByLabel("Seite hinzufügen")
    .selectOption({ value: featured.id });
  await featuredTile.getByRole("button", { name: "Hinzufügen" }).click();
  await featuredTile.getByRole("button", { name: "Speichern" }).click();

  const dashboardTile = sectionByHeading(page, "Dashboard");
  await dashboardTile.getByLabel("Seite").selectOption({ value: dashboard.id });
  await dashboardTile.getByRole("button", { name: "Speichern" }).click();

  const linkTile = sectionByHeading(page, "Verknüpfte Seiten");
  await linkTile
    .getByLabel("Support-Seite")
    .selectOption({ value: support.id });
  await linkTile.getByRole("button", { name: "Speichern" }).click();

  /**
   * Each tile stores through a form of its own, and their success toasts
   * stack — so what they stored is what gets asserted, not the toasts.
   */
  await expect
    .poll(async () => {
      const settings = await prisma.setting.findMany({
        where: { citizenId: null, oauthGrantId: null },
      });
      return Object.fromEntries(
        settings.map((setting) => [setting.key, setting.value]),
      );
    })
    .toEqual({
      [SettingKey.WikiFeaturedPageIds]: [featured.id],
      [SettingKey.WikiDashboardPageId]: dashboard.id,
      [SUPPORT_LINK_SETTING_KEY]: support.id,
    });
  await expectAuditEvents(prisma, ["SETTING_UPDATED"]);

  /**
   * The top bar is in the layout of the app. Before a navigation, it shows
   * the new support link only when the action refreshes the layout.
   */
  await expect(
    page.getByRole("link", { name: "Support", exact: true }),
  ).toHaveAttribute("href", `/app/wiki/${support.id}/${support.slug}`);

  await page.goto("/app/wiki");
  await expect(
    sectionByHeading(page, "Featured").getByRole("link", {
      name: /Einsteigerguide/,
    }),
  ).toBeVisible();

  await page.goto("/app/dashboard");
  await expect(
    page.getByText("Wichtige Neuigkeiten.").filter({ visible: true }),
  ).toBeVisible();

  await page.goto("/app/wiki/link/support");
  await expect(page).toHaveURL(`/app/wiki/${support.id}/${support.slug}`);

  await prisma.setting.deleteMany({
    where: { key: SUPPORT_LINK_SETTING_KEY },
  });
  await page.goto("/app/wiki/link/support");
  await expect(page).toHaveURL("/app/wiki");
});

const featuredPageHandle = (page: Page, title: string) =>
  sectionByHeading(page, "Featured Seiten").getByRole("button", {
    name: `"${title}" verschieben`,
  });

const REORDER_GESTURES = [
  {
    name: "keyboard",
    drag: (page: Page) =>
      sortByKeyboard(featuredPageHandle(page, "Einsteigerguide")),
  },
  {
    name: "mouse",
    drag: (page: Page) =>
      sortByMouse(
        featuredPageHandle(page, "Einsteigerguide"),
        featuredPageHandle(page, "Regelwerk"),
      ),
  },
  {
    name: "touch",
    drag: (page: Page) =>
      sortByTouch(
        featuredPageHandle(page, "Einsteigerguide"),
        featuredPageHandle(page, "Regelwerk"),
      ),
  },
] as const;

for (const { name, drag } of REORDER_GESTURES) {
  test(`reordering the featured pages by ${name} changes the stored order`, async ({
    page,
    prisma,
    signIn,
  }) => {
    const manager = await createCitizen(prisma, {
      handle: "wiki-verwalter",
      permissionStrings: ["wiki;manage"],
    });
    const first = await createWikiPage(prisma, {
      title: "Einsteigerguide",
      visibility: WikiPageVisibilityChoice.Public,
    });
    const second = await createWikiPage(prisma, {
      title: "Regelwerk",
      visibility: WikiPageVisibilityChoice.Public,
    });
    await setWikiFeaturedPages(prisma, [first.id, second.id]);

    const hydrationErrors = collectHydrationErrors(page);

    await signIn(manager.user);
    await page.goto("/app/wiki/settings");
    await waitForAppShellHydration(page);

    await expect(
      featuredPageHandle(page, "Einsteigerguide"),
    ).toHaveAccessibleDescription(/Leertaste/);
    await drag(page);
    await expect
      .poll(() => dragNarration(page))
      .toContain('"Einsteigerguide" auf Position 2 von 2 abgelegt.');

    const featuredTile = sectionByHeading(page, "Featured Seiten");
    await expect(featuredTile.getByRole("listitem")).toHaveText([
      "Regelwerk",
      "Einsteigerguide",
    ]);

    await featuredTile.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText(SAVED_TEXT)).toBeVisible();
    await expect
      .poll(() => findAdminSettingValue(prisma, SettingKey.WikiFeaturedPageIds))
      .toEqual([second.id, first.id]);

    /**
     * Without a fixed id, the drag and drop context of the second server
     * render does not agree with the browser (see FlowsTableClient).
     */
    await page.reload();
    await waitForAppShellHydration(page);
    await expect(featuredTile.getByRole("listitem")).toHaveText([
      "Regelwerk",
      "Einsteigerguide",
    ]);
    expect(hydrationErrors).toEqual([]);
  });
}

/**
 * Reserved by RFC 2606, so neither the browser nor a resolver ever reaches
 * anything: the test is about what the page renders, not about a live embed.
 */
const ALLOWED_DOMAIN = "eingebettet.invalid";
const BLOCKED_DOMAIN = "fremd.invalid";

test("the iframe allowlist decides which domains a page may embed", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "wiki-verwalter",
    permissionStrings: ["wiki;manage"],
  });

  await signIn(manager.user);
  await page.goto("/app/wiki/settings");
  await waitForAppShellHydration(page);

  const allowlistTile = sectionByHeading(
    page,
    "Freigegebene Domains für iframes",
  );
  await expect(
    allowlistTile.getByText("Keine Domains freigegeben."),
  ).toBeVisible();

  await allowlistTile.getByLabel("Domain hinzufügen").fill(ALLOWED_DOMAIN);
  await allowlistTile.getByRole("button", { name: "Hinzufügen" }).click();
  await expect(allowlistTile.getByText(ALLOWED_DOMAIN)).toBeVisible();

  await allowlistTile.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  await expect
    .poll(() => findAdminSettingValue(prisma, SettingKey.WikiIframeAllowlist))
    .toEqual([ALLOWED_DOMAIN]);

  const embedPage = await createWikiPage(prisma, {
    title: "Eingebettetes",
    content: wikiDocument(
      wikiEmbed(`https://${ALLOWED_DOMAIN}/eingebettet`),
      wikiEmbed(`https://${BLOCKED_DOMAIN}/eingebettet`),
    ),
  });
  await page.goto(`/app/wiki/${embedPage.id}/${embedPage.slug}`);

  await expect(page.locator("iframe")).toHaveAttribute(
    "src",
    `https://${ALLOWED_DOMAIN}/eingebettet`,
  );
  await expect(
    page.getByText(
      `Eingebettete Inhalte von dieser Domain sind nicht erlaubt: https://${BLOCKED_DOMAIN}/eingebettet`,
    ),
  ).toBeVisible();

  await page.goto("/app/wiki/settings");
  await waitForAppShellHydration(page);
  await allowlistTile
    .getByRole("button", { name: `"${ALLOWED_DOMAIN}" entfernen` })
    .click();
  await allowlistTile.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();

  /** The empty list is the default, thus the save removes the row */
  await expect
    .poll(() => findAdminSettingValue(prisma, SettingKey.WikiIframeAllowlist))
    .toBeNull();
});
