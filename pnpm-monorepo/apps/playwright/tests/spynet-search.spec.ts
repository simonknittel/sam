import type { Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import { SearchMatchKind } from "@sam-monorepo/domain";
import { menuOf, searchInMenu, searchInSpynet } from "../fixtures/command-menu";
import { createCitizen, type TestCitizen } from "../fixtures/factories";
import { ALL_RESULTS_TEXT } from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const NO_RESULTS_TEXT = "Keine Ergebnisse";

/** Without the link to all results */
const hitsOf = (page: Page) =>
  menuOf(page).getByRole("option").filter({ hasNotText: ALL_RESULTS_TEXT });

const hitOf = (page: Page, id: string) =>
  hitsOf(page).filter({ hasText: `Internal ID: ${id}` });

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

test("the search finds a citizen by a part of the handle and opens the citizen", async ({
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
  await searchInSpynet(page, "derfal", hitOf(page, target.entity.id));
  await expect(hitsOf(page)).toHaveCount(1);
  await expect(hitOf(page, target.entity.id)).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("Enter");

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

  await searchInSpynet(page, "koperlikus", hitOf(page, target.entity.id));
  await expect(hitsOf(page)).toHaveCount(1);

  await searchInSpynet(page, "Sterlwacht", hitOf(page, organization.id));
  await expect(hitsOf(page)).toHaveCount(1);
});

test("a chip limits the search to the organizations, and the arrow keys and Enter open one", async ({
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
  await searchInSpynet(page, "sirius", hitOf(page, organization.id));
  await expect(hitsOf(page)).toHaveCount(2);

  const organizationChip = menuOf(page)
    .getByRole("group", { name: "Nach Quelle filtern" })
    .getByRole("button", { name: "Organisationen" });
  await organizationChip.click();
  await expect(hitsOf(page)).toHaveCount(1);
  await expect(hitOf(page, organization.id)).toBeVisible();
  await organizationChip.click();
  await expect(hitsOf(page)).toHaveCount(2);

  await expect(hitsOf(page).first()).toContainText(citizen.entity.id);
  await page.keyboard.press("ArrowDown");
  await expect(hitOf(page, organization.id)).toHaveAttribute(
    "aria-selected",
    "true",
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

  const expectRequestedHits = async (page: Page, ids: readonly string[]) => {
    const response = await requestSearch(page, MATCHING_QUERY);
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      result: { data: { json: { hits: ids.map((id) => ({ id })) } } },
    });
  };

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
    await searchInSpynet(page, MATCHING_QUERY, hitOf(page, citizen.entity.id));
    await expect(hitsOf(page)).toHaveCount(1);
    await expectRequestedHits(page, [citizen.entity.id]);
  });

  /** The app Spynet has no tab for such a viewer, thus only Ctrl+K itself */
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
    await searchInMenu(
      page,
      MATCHING_QUERY,
      hitsOf(page).filter({ hasText: "Merkur Handelsgilde" }),
    );
    await expect(hitsOf(page)).toHaveCount(1);
    await expectRequestedHits(page, [organization.id]);
  });

  test("a viewer with neither permission gets no hits", async ({
    page,
    prisma,
    signIn,
    synchronizeSearchIndex,
  }) => {
    const viewer = await createCitizen(prisma, { handle: "ohne-spynet" });
    await createMatchingCitizenAndOrganization(prisma, viewer);

    await synchronizeSearchIndex();
    await signIn(viewer.user);
    await expectRequestedHits(page, []);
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
    await searchInSpynet(page, query, menuOf(page).getByText(NO_RESULTS_TEXT));
  }
});
