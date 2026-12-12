import { prisma } from "@sam-monorepo/database";
import {
  ConfirmationStatus,
  OrganizationMembershipType,
  OrganizationMembershipVisibility,
} from "@sam-monorepo/database/client";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { confirmOrganizationMembership } from "../organizations/confirmOrganizationMembership.js";
import { OpenDecisionKind } from "./openDecision.js";
import {
  countOpenDecisions,
  listOpenDecisions,
} from "./openDecisionSources.js";

const CONFIRMER_PERMISSIONS = [
  "organizationMembership;confirm",
  "organization;read",
];

beforeEach(async () => {
  await truncateAllTables();
});

test("a confirmer sees the memberships without a decision that the activity table shows, until the decision", async () => {
  const [confirmer, member, organization] = await Promise.all([
    prisma.citizen.create({ data: { handle: "confirmer" } }),
    prisma.citizen.create({ data: { handle: "member" } }),
    prisma.organization.create({
      data: { name: "Test Org", spectrumId: "TESTORG" },
    }),
  ]);
  const publicEntry = await prisma.organizationMembershipHistoryEntry.create({
    data: {
      organizationId: organization.id,
      citizenId: member.id,
      type: OrganizationMembershipType.MAIN,
      visibility: OrganizationMembershipVisibility.PUBLIC,
    },
  });
  // The table shows a redacted membership only with `alsoVisibilityRedacted`
  await prisma.organizationMembershipHistoryEntry.create({
    data: {
      organizationId: organization.id,
      citizenId: member.id,
      type: OrganizationMembershipType.AFFILIATE,
      visibility: OrganizationMembershipVisibility.REDACTED,
    },
  });

  const { context } = createTestApplicationContext();
  const confirmerActor = createTestActor({
    userId: "confirmer-user",
    citizen: { id: confirmer.id, handle: confirmer.handle },
    permissionStrings: CONFIRMER_PERMISSIONS,
  });
  const kind = OpenDecisionKind.SpynetOrganizationMembership;

  expect(await countOpenDecisions(context, confirmerActor, kind)).toBe(1);
  expect(await listOpenDecisions(context, confirmerActor, kind)).toEqual([
    expect.objectContaining({
      kind,
      subjectId: organization.id,
      subjectName: "Test Org",
      count: 1,
    }),
  ]);

  // The use case needs a citizen
  const withoutCitizenActor = createTestActor({
    userId: "confirmer-user",
    permissionStrings: CONFIRMER_PERMISSIONS,
  });
  expect(await countOpenDecisions(context, withoutCitizenActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, withoutCitizenActor, kind)).toEqual(
    [],
  );

  await confirmOrganizationMembership(context, confirmerActor, {
    history_entry_id: publicEntry.id,
    organization_id: organization.id,
    citizen_id: member.id,
    confirmed: ConfirmationStatus.CONFIRMED,
  });

  expect(await countOpenDecisions(context, confirmerActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, confirmerActor, kind)).toEqual([]);
});
