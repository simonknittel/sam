import type { Locator, Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import { SearchMatchKind } from "@sam-monorepo/domain";
import { createCitizen, type TestCitizen } from "../fixtures/factories";
import {
  ALL_RESULTS_TEXT,
  fillUntilVisible,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const NO_RESULTS_TEXT = "Keine Ergebnisse";

const tileInput = (page: Page) =>
  page.getByRole("combobox", { name: "Spynet durchsuchen" });

/** Without the link to all results */
const hitsIn = (scope: Locator) =>
  scope.getByRole("option").filter({ hasNotText: ALL_RESULTS_TEXT });

/** The popup of the tile is in a portal, thus the hits are not in the tile */
const tileHits = (page: Page) => hitsIn(page.getByRole("listbox"));

const hitOf = (scope: Page | Locator, id: string) =>
  scope.getByRole("option").filter({ hasText: `Internal ID: ${id}` });

/**
 * Each search starts with a new page load, thus an assertion cannot pass on
 * the hits of the previous query
 */
const searchInTile = async (page: Page, query: string, reaction: Locator) => {
  await page.goto("/app/dashboard");
  await fillUntilVisible(tileInput(page), query, reaction);
};

/** The request of the tRPC client without a batch, with a superjson input */
const requestSearch = (page: Page, query: string) =>
  page.request.get("/api/trpc/spynet.search", {
    params: new URLSearchParams({
      input: JSON.stringify({ json: { query, match: SearchMatchKind.Exact } }),
    }),
  });

const createOrganization = (
  prisma: PrismaClient,
  creator: TestCitizen,
  name: string,
  spectrumId: string,
) =>
  prisma.organization.create({
    data: { name, spectrumId, createdById: creator.entity.id },
  });

test("the tile finds a citizen by a part of the handle and opens the citizen", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "spynet-leser",
    permissionStrings: ["citizen;read"],
  });
  const target = await createCitizen(prisma, { handle: "wanderfalke" });
  await createCitizen(prisma, { handle: "eisvogel" });

  await synchronizeSearchIndex();
  await signIn(viewer.user);
  await searchInTile(page, "derfal", hitOf(page, target.entity.id));
  await expect(tileHits(page)).toHaveCount(1);

  await hitOf(page, target.entity.id).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "wanderfalke" }),
  ).toBeVisible();
  await expect(page).toHaveURL(`/app/spynet/citizen/${target.entity.id}`);
});

test("the search finds a handle and an organization name with one wrong letter", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "spynet-leser",
    permissionStrings: ["citizen;read", "organization;read"],
  });
  const target = await createCitizen(prisma, { handle: "kopernikus" });
  await createCitizen(prisma, { handle: "blaumeise" });
  const organization = await createOrganization(
    prisma,
    viewer,
    "Sternwacht Kollektiv",
    "STWK",
  );

  await synchronizeSearchIndex();
  await signIn(viewer.user);

  await searchInTile(page, "koperlikus", hitOf(page, target.entity.id));
  await expect(tileHits(page)).toHaveCount(1);

  await searchInTile(page, "Sterlwacht", hitOf(page, organization.id));
  await expect(tileHits(page)).toHaveCount(1);
});

test("the arrow keys and Enter open an organization from the tile", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "spynet-leser",
    permissionStrings: [
      "citizen;read",
      "organization;read",
      /**
       * Without this permission, the memberships tile makes the full
       * organization page forbidden
       */
      "organizationMembership;read",
    ],
  });
  const citizen = await createCitizen(prisma, { handle: "sirius" });
  const organization = await createOrganization(
    prisma,
    viewer,
    "Sirius Kartell",
    "SIRIUSKARTELL",
  );

  await synchronizeSearchIndex();
  await signIn(viewer.user);
  await searchInTile(page, "sirius", hitOf(page, organization.id));

  await expect(tileHits(page)).toHaveCount(2);
  await expect(tileHits(page).first()).toContainText(citizen.entity.id);

  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(hitOf(page, organization.id)).toHaveAttribute(
    "data-highlighted",
  );
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", { name: "Sirius Kartell" }),
  ).toBeVisible();
  await expect(page).toHaveURL(`/app/spynet/organization/${organization.id}`);
});

test.describe("permissions", () => {
  const MATCHING_QUERY = "merkur";

  const createMatchingCitizenAndOrganization = async (
    prisma: PrismaClient,
    creator: TestCitizen,
  ) => ({
    citizen: await createCitizen(prisma, { handle: "merkurlotse" }),
    organization: await createOrganization(
      prisma,
      creator,
      "Merkur Handelsgilde",
      "MERKURGILDE",
    ),
  });

  test("a viewer with only citizen;read gets no organizations", async ({
    page,
    prisma,
    signIn,
    synchronizeSearchIndex,
  }) => {
    const viewer = await createCitizen(prisma, {
      handle: "nur-citizens",
      permissionStrings: ["citizen;read"],
    });
    const { citizen } = await createMatchingCitizenAndOrganization(
      prisma,
      viewer,
    );

    await synchronizeSearchIndex();
    await signIn(viewer.user);
    await searchInTile(page, MATCHING_QUERY, hitOf(page, citizen.entity.id));
    await expect(tileHits(page)).toHaveCount(1);

    /**
     * The request gets to the procedure. The test for a viewer with neither
     * permission sends the same request.
     */
    const response = await requestSearch(page, MATCHING_QUERY);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      result: { data: { json: { hits: [{ id: citizen.entity.id }] } } },
    });
  });

  test("a viewer with only organization;read gets no citizens", async ({
    page,
    prisma,
    signIn,
    synchronizeSearchIndex,
  }) => {
    const viewer = await createCitizen(prisma, {
      handle: "nur-organisationen",
      permissionStrings: ["organization;read"],
    });
    const { organization } = await createMatchingCitizenAndOrganization(
      prisma,
      viewer,
    );

    await synchronizeSearchIndex();
    await signIn(viewer.user);
    await searchInTile(page, MATCHING_QUERY, hitOf(page, organization.id));
    await expect(tileHits(page)).toHaveCount(1);
  });

  test("a viewer with neither permission has no tile and gets no hits", async ({
    page,
    prisma,
    signIn,
    synchronizeSearchIndex,
  }) => {
    const viewer = await createCitizen(prisma, { handle: "ohne-spynet" });
    await createMatchingCitizenAndOrganization(prisma, viewer);

    await synchronizeSearchIndex();
    await signIn(viewer.user);
    await page.goto("/app/dashboard");

    /** The heading and the tile render in the same server response */
    await expect(
      page.getByRole("heading", { name: "Spynet", exact: true }),
    ).toBeVisible();
    await expect(tileInput(page)).toHaveCount(0);

    const response = await requestSearch(page, MATCHING_QUERY);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      result: { data: { json: { hits: [] } } },
    });
  });
});

test("a search that contains only special characters finds nothing", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "spynet-leser",
    permissionStrings: ["citizen;read", "organization;read"],
  });
  await createCitizen(prisma, { handle: "wanderfalke" });
  await createCitizen(prisma, { handle: "eisvogel" });
  await createOrganization(prisma, viewer, "Sternwacht Kollektiv", "STWK");

  await synchronizeSearchIndex();
  await signIn(viewer.user);

  // The search engine finds everything for an empty search
  for (const query of ["%%", "__"]) {
    await searchInTile(page, query, page.getByText(NO_RESULTS_TEXT));
  }
});

test("the Cmd+K search opens a citizen", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "spynet-leser",
    permissionStrings: ["citizen;read"],
  });
  const target = await createCitizen(prisma, { handle: "wanderfalke" });
  await createCitizen(prisma, { handle: "eisvogel" });

  await synchronizeSearchIndex();
  await signIn(viewer.user);
  await page.goto("/app/dashboard");
  await waitForAppShellHydration(page);

  const dialog = page.getByRole("dialog", { name: "Navigation" });
  await page.keyboard.press("ControlOrMeta+k");
  await expect(dialog).toBeVisible();

  await dialog.getByRole("option", { name: "Spynet", exact: true }).click();
  await dialog.getByRole("option", { name: "Spynet durchsuchen" }).click();
  await expect(dialog.getByText("Mindestens 2 Zeichen eingeben")).toBeVisible();

  await fillUntilVisible(
    dialog.getByPlaceholder("Suche ..."),
    "anderf",
    hitOf(dialog, target.entity.id),
  );
  await expect(hitsIn(dialog)).toHaveCount(1);
  await expect(hitOf(dialog, target.entity.id)).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Enter");

  await expect(
    page.getByRole("heading", { level: 1, name: "wanderfalke" }),
  ).toBeVisible();
  await expect(page).toHaveURL(`/app/spynet/citizen/${target.entity.id}`);
});

test("a chip limits the tile to one source, and an empty text removes it", async ({
  page,
  prisma,
  signIn,
  synchronizeSearchIndex,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "sternwacht",
    permissionStrings: ["citizen;read", "organization;read"],
  });
  const organization = await createOrganization(
    prisma,
    viewer,
    "Sternwacht Kollektiv",
    "STERNW",
  );
  await synchronizeSearchIndex();
  await signIn(viewer.user);

  await searchInTile(page, "sternwacht", hitOf(page, organization.id));
  await expect(tileHits(page)).toHaveCount(2);

  // With the keyboard: the popup is not next to the input in the document
  const citizenChip = page.getByRole("button", { name: "Citizens" });
  await page.keyboard.press("Tab");
  await expect(citizenChip).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(tileHits(page)).toHaveCount(1);
  await expect(hitOf(page, organization.id)).toBeVisible();

  await tileInput(page).fill("");
  await tileInput(page).fill("sternwacht");
  await expect(tileHits(page)).toHaveCount(2);

  // From the chips to the hits, back, and out of the search
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(tileInput(page)).toBeFocused();
  await expect(tileHits(page).first()).toHaveAttribute("data-highlighted");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(tileInput(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(tileHits(page)).toHaveCount(0);
});
