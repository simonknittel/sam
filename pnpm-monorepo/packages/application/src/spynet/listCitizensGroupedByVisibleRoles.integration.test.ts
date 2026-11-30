import { prisma } from "@sam-monorepo/database";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { listCitizensGroupedByVisibleRoles } from "./listCitizensGroupedByVisibleRoles.js";

beforeEach(async () => {
  await truncateAllTables();
});

const createCitizenWithRoles = (
  handle: string,
  roles: readonly { readonly id: string }[],
) =>
  prisma.citizen.create({
    data: {
      handle,
      roleAssignments: {
        create: roles.map((role) => ({ role: { connect: { id: role.id } } })),
      },
    },
  });

test("an actor without otherRole;read for a role gets no group of the role and no citizen that only the role brings in", async () => {
  const pilotRole = await prisma.role.create({ data: { name: "Pilot" } });
  const secretRole = await prisma.role.create({
    data: { name: "Geheimdienst" },
  });
  const pilot = await createCitizenWithRoles("pilot", [pilotRole]);
  const doubleAgent = await createCitizenWithRoles("double-agent", [
    pilotRole,
    secretRole,
  ]);
  await createCitizenWithRoles("secret-agent", [secretRole]);
  const actor = createTestActor({
    userId: "manager",
    permissionStrings: [`otherRole;read;roleId=${pilotRole.id}`],
  });
  const { context } = createTestApplicationContext();

  expect(await listCitizensGroupedByVisibleRoles(context, actor)).toEqual({
    citizens: [
      { id: doubleAgent.id, handle: "double-agent", deletedAt: null },
      { id: pilot.id, handle: "pilot", deletedAt: null },
    ],
    roleGroups: [
      { roleId: pilotRole.id, citizenIds: [doubleAgent.id, pilot.id] },
    ],
  });
});
