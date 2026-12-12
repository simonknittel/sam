import { prisma } from "@sam-monorepo/database";
import { AuditEventType, NotificationKind } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ForbiddenError } from "../errors.js";
import { deleteRoleAssignment } from "./deleteRoleAssignment.js";
import { updateRoleAssignments } from "./updateRoleAssignments.js";

beforeEach(async () => {
  await truncateAllTables();
});

test("notifies the citizen about each added role, but not the actor about a role for the own citizen", async () => {
  const role = await prisma.role.create({ data: { name: "Pilot" } });
  const [member, manager] = await Promise.all([
    prisma.citizen.create({ data: { handle: "member" } }),
    prisma.citizen.create({ data: { handle: "manager" } }),
  ]);
  const actor = createTestActor({
    userId: "manager",
    citizen: { id: manager.id, handle: manager.handle },
    permissionStrings: [`otherRole;assign;roleId=${role.id}`],
  });
  const { context, notifications } = createTestApplicationContext();

  for (const citizen of [member, manager]) {
    const output = await updateRoleAssignments(context, actor, {
      citizen_id: citizen.id,
      role_ids: [role.id],
    });
    expect(output.changes).toEqual([{ role_id: role.id, enabled: true }]);
  }

  expect(notifications).toEqual([
    {
      type: NotificationKind.RoleAdded,
      payload: { citizenId: member.id, roleId: role.id },
    },
  ]);
});

test("a manager changes only the role assignments that the permissions allow, and deleteRoleAssignment refuses a role without otherRole;dismiss", async () => {
  const [pilot, scout, medic] = await Promise.all([
    prisma.role.create({ data: { name: "Pilot" } }),
    prisma.role.create({ data: { name: "Scout" } }),
    prisma.role.create({ data: { name: "Medic" } }),
  ]);
  const [member, manager] = await Promise.all([
    prisma.citizen.create({
      data: {
        handle: "member",
        roleAssignments: { create: { roleId: medic.id } },
      },
    }),
    prisma.citizen.create({ data: { handle: "manager" } }),
  ]);
  const actor = createTestActor({
    userId: "manager",
    citizen: { id: manager.id, handle: manager.handle },
    permissionStrings: [
      "otherRole;read;roleId=*",
      `otherRole;assign;roleId=${pilot.id}`,
    ],
  });
  const { context, auditEvents } = createTestApplicationContext();

  const output = await updateRoleAssignments(context, actor, {
    citizen_id: member.id,
    role_ids: [pilot.id, scout.id],
  });
  await expect(
    deleteRoleAssignment(context, actor, {
      citizen_id: member.id,
      role_id: medic.id,
    }),
  ).rejects.toThrow(ForbiddenError);

  expect(output.changes).toEqual([{ role_id: pilot.id, enabled: true }]);
  expect(
    await prisma.roleAssignment.findMany({
      where: { citizenId: member.id },
      select: { roleId: true },
      orderBy: { role: { name: "asc" } },
    }),
  ).toEqual([{ roleId: medic.id }, { roleId: pilot.id }]);
  expect(
    await prisma.roleAssignmentChange.findMany({
      select: { roleId: true, type: true },
    }),
  ).toEqual([{ roleId: pilot.id, type: "ADD" }]);
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.ROLE_ASSIGNMENTS_UPDATED,
      data: {
        citizenId: member.id,
        changes: [{ roleId: pilot.id, enabled: true }],
      },
      createdById: "manager",
    },
  ]);
});

test("a save keeps an assigned role that the manager may dismiss but cannot see", async () => {
  const [visible, hidden] = await Promise.all([
    prisma.role.create({ data: { name: "Visible" } }),
    prisma.role.create({ data: { name: "Hidden" } }),
  ]);
  const [member, manager] = await Promise.all([
    prisma.citizen.create({
      data: {
        handle: "member",
        roleAssignments: {
          create: [{ roleId: visible.id }, { roleId: hidden.id }],
        },
      },
    }),
    prisma.citizen.create({ data: { handle: "manager" } }),
  ]);
  const actor = createTestActor({
    userId: "manager",
    citizen: { id: manager.id, handle: manager.handle },
    permissionStrings: [
      `otherRole;read;roleId=${visible.id}`,
      "otherRole;dismiss;roleId=*",
    ],
  });
  const { context } = createTestApplicationContext();

  const output = await updateRoleAssignments(context, actor, {
    citizen_id: member.id,
    role_ids: [visible.id],
  });

  expect(output.changes).toEqual([]);
  expect(
    await prisma.roleAssignment.count({
      where: { citizenId: member.id, roleId: hidden.id },
    }),
  ).toBe(1);
});
