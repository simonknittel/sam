import {
  ConfirmationStatus,
  OrganizationMembershipType,
  OrganizationMembershipVisibility,
  RoleAssignmentChangeType,
} from "@sam-monorepo/database/client";
import {
  createCitizen,
  ONE_DAY_MS,
  ONE_MINUTE_MS,
} from "../fixtures/factories";
import {
  clickUntilUrl,
  dateParam,
  fillUntilUrl,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

/** Mirrors ACTIVITY_PAGE_SIZE of the app's activity module */
const ACTIVITY_PAGE_SIZE = 50;

/** Only roles the reader may see contribute role history rows */
const ROLE_HISTORY_PERMISSIONS = ["otherRole;read;roleId=*"];

test("the spynet activity table paginates and filters", async ({
  page,
  prisma,
  signIn,
}) => {
  const viewer = await createCitizen(prisma, {
    handle: "aktivitaets-leser",
    permissionStrings: [
      "spynetActivity;read",
      "citizen;read",
      "organization;read",
      "organizationMembership;read",
      ...ROLE_HISTORY_PERMISSIONS,
    ],
  });
  const target = await createCitizen(prisma, { handle: "zielperson" });

  const organization = await prisma.organization.create({
    data: {
      name: "Sinister Incorporated",
      spectrumId: "S1NISTER",
      createdById: viewer.entity.id,
      createdAt: new Date(Date.now() - 10 * ONE_DAY_MS),
    },
  });

  const MEMBERSHIP_ENTRIES = ACTIVITY_PAGE_SIZE + 1;
  await prisma.organizationMembershipHistoryEntry.createMany({
    data: Array.from({ length: MEMBERSHIP_ENTRIES }, (unused, index) => ({
      organizationId: organization.id,
      citizenId: target.entity.id,
      type: OrganizationMembershipType.MAIN,
      visibility: OrganizationMembershipVisibility.PUBLIC,
      confirmed: ConfirmationStatus.CONFIRMED,
      createdById: viewer.entity.id,
      createdAt: new Date(Date.now() - (index + 1) * ONE_MINUTE_MS),
    })),
  });

  await prisma.roleAssignmentChange.create({
    data: {
      citizenId: target.entity.id,
      roleId: viewer.role.id,
      type: RoleAssignmentChangeType.ADD,
      createdById: viewer.entity.id,
    },
  });

  const rows = page.locator("tbody tr").filter({ visible: true });
  const organizationCreatedText = page
    .locator("#main-content")
    .getByText("Erstellt unter dem Namen");

  await signIn(viewer.user);
  /** The activity is the first tab of the Spynet */
  await page.goto("/app/spynet");

  await expect(rows).toHaveCount(ACTIVITY_PAGE_SIZE);
  await expect(page).toHaveURL("/app/spynet/activity");
  await expect(rows.first()).toContainText("Rolle");
  await expect(page.getByRole("button", { name: "Zurück" })).toBeDisabled();

  await clickUntilUrl(
    page,
    page.getByRole("button", { name: "Weiter" }),
    /cursor=/,
  );
  await expect(rows).toHaveCount(MEMBERSHIP_ENTRIES + 2 - ACTIVITY_PAGE_SIZE);
  await expect(organizationCreatedText).toBeVisible();

  await clickUntilUrl(
    page,
    page.getByRole("button", { name: "Zurück" }),
    /direction=prev/,
  );
  await expect(rows).toHaveCount(ACTIVITY_PAGE_SIZE);
  await expect(organizationCreatedText).toHaveCount(0);

  await page.goto("/app/spynet/activity?type=role-assignment");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText("Rollen-Zuweisung");

  const fiveDaysAgo = dateParam(new Date(Date.now() - 5 * ONE_DAY_MS));
  await page.goto(
    `/app/spynet/activity?type=role-assignment&to=${fiveDaysAgo}`,
  );
  await expect(
    page
      .locator("#main-content")
      .getByText("Keine Aktivität für diese Filter."),
  ).toBeVisible();

  /** A citizen without activity is no actor to choose, thus the list ignores the value */
  await page.goto(`/app/spynet/activity?actor=${target.entity.id}`);
  await expect(rows).toHaveCount(ACTIVITY_PAGE_SIZE);

  /** A changed filter starts the list on the first page again */
  await page.goto("/app/spynet/activity");
  await clickUntilUrl(
    page,
    page.getByRole("button", { name: "Weiter" }),
    /cursor=/,
  );
  await fillUntilUrl(
    page,
    page.getByLabel("Von"),
    fiveDaysAgo,
    new RegExp(`from=${fiveDaysAgo}`),
  );
  await expect(page).not.toHaveURL(/cursor=|direction=/);
  await expect(page.getByRole("button", { name: "Zurück" })).toBeDisabled();
  await expect(rows.first()).toContainText("Rolle");
  /** Without the filter, the organization of 10 days ago is the third row of page 2 */
  await clickUntilUrl(
    page,
    page.getByRole("button", { name: "Weiter" }),
    /cursor=/,
  );
  await expect(rows).toHaveCount(MEMBERSHIP_ENTRIES + 1 - ACTIVITY_PAGE_SIZE);
  await expect(organizationCreatedText).toHaveCount(0);
});

test("the citizen's role history only shows for readable roles", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const target = await createCitizen(prisma, { handle: "zielperson" });

  const reader = await createCitizen(prisma, {
    handle: "rollen-leser",
    permissionStrings: ["citizen;read", ...ROLE_HISTORY_PERMISSIONS],
  });
  const outsider = await createCitizen(prisma, {
    handle: "ohne-rollenrecht",
    permissionStrings: ["citizen;read"],
  });

  await prisma.roleAssignmentChange.create({
    data: {
      citizenId: target.entity.id,
      roleId: reader.role.id,
      type: RoleAssignmentChangeType.ADD,
      createdById: reader.entity.id,
    },
  });

  await signIn(reader.user);
  await page.goto(`/app/spynet/citizen/${target.entity.id}/roles`);
  await expect(page.getByRole("heading", { name: "Verlauf" })).toBeVisible();
  await expect(page.locator("tbody tr").filter({ visible: true })).toHaveCount(
    1,
  );

  await switchUser(outsider.user);
  await page.goto(`/app/spynet/citizen/${target.entity.id}/roles`);
  await expect(page.getByRole("heading", { name: "Rollen" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Verlauf" })).toHaveCount(0);
});
