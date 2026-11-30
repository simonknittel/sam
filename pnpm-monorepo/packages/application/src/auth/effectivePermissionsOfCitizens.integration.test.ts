import { prisma } from "@sam-monorepo/database";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import {
  createCitizenWithInheritedPermissions,
  createCitizenWithLeveledRole,
  MAXIMUM_LEVEL,
} from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { findCitizenIdsWithPermissions } from "./effectivePermissionsOfCitizens.js";

const PERMISSION_STRINGS = ["wiki;manage"];

beforeEach(async () => {
  await truncateAllTables();
});

test("a citizen has the permissions of an inherited role and of a role at its maximum level, but not below it, and a deleted citizen has none", async () => {
  const inherited = await createCitizenWithInheritedPermissions(
    "inherited",
    PERMISSION_STRINGS,
  );
  const atMaximumLevel = await createCitizenWithLeveledRole(
    "at-maximum-level",
    PERMISSION_STRINGS,
    MAXIMUM_LEVEL,
  );
  await createCitizenWithLeveledRole(
    "below-maximum-level",
    PERMISSION_STRINGS,
    MAXIMUM_LEVEL - 1,
  );
  const deleted = await createCitizenWithLeveledRole(
    "deleted",
    PERMISSION_STRINGS,
    MAXIMUM_LEVEL,
  );
  await prisma.citizen.update({
    where: { id: deleted.id },
    data: { deletedAt: TEST_NOW },
  });
  const { context } = createTestApplicationContext();

  await expect(
    findCitizenIdsWithPermissions(context, {}, [
      { resource: "wiki", operation: "manage" },
    ]),
  ).resolves.toEqual(new Set([inherited.id, atMaximumLevel.id]));
});
