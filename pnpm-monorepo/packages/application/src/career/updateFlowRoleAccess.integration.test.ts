import { prisma } from "@sam-monorepo/database";
import { FlowRoleAccessType } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  getAccessGranteeKey,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createAccessGrants, findAccessGrants } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { loadFlowContext } from "./flowContext.js";
import { updateFlowRoleAccess } from "./updateFlowRoleAccess.js";

beforeEach(async () => {
  await truncateAllTables();
});

const manager = createTestActor({
  userId: "manager",
  permissionStrings: ["career;manage"],
});

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

const sortGrants = (grants: readonly AccessGrant[]) =>
  grants.toSorted((first, second) =>
    getAccessGranteeKey(first.grantee).localeCompare(
      getAccessGranteeKey(second.grantee),
    ),
  );

test("the read tier gives View, the edit tier Edit, and a role in both tiers Edit", async () => {
  const [reader, editor, both, removed] = await Promise.all(
    ["Leser", "Bearbeiter", "Beide", "Entfernt"].map((name) =>
      prisma.role.create({ data: { name } }),
    ),
  );
  const flow = await prisma.flow.create({
    data: { name: "Academy", slug: "academy" },
  });
  const item = { kind: AccessItemKind.Flow, id: flow.id };
  await createAccessGrants(item, [roleGrant(removed!.id, AccessLevel.Edit)]);
  const { context, auditEvents } = createTestApplicationContext();

  const output = await updateFlowRoleAccess(context, manager, {
    flow_id: flow.id,
    read_role_ids: [reader!.id, both!.id],
    update_role_ids: [editor!.id, both!.id],
  });

  expect(output).toEqual({
    flow_id: flow.id,
    read_role_ids: [reader!.id],
    update_role_ids: [editor!.id, both!.id],
  });
  expect(sortGrants(await findAccessGrants(item))).toEqual(
    sortGrants([
      roleGrant(reader!.id, AccessLevel.View),
      roleGrant(editor!.id, AccessLevel.Edit),
      roleGrant(both!.id, AccessLevel.Edit),
    ]),
  );
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.CAREER_FLOW_ROLE_ACCESS_UPDATED,
      data: {
        flowId: flow.id,
        readRoleIds: [reader!.id],
        updateRoleIds: [editor!.id, both!.id],
      },
      createdById: manager.userId,
    },
  ]);

  /** The previous release reads the old rows until the contract migration */
  const legacyRows = await prisma.flowRoleAccess.findMany({
    where: { flowId: flow.id },
    select: { roleId: true, type: true },
  });
  expect(
    legacyRows.toSorted((first, second) =>
      first.roleId.localeCompare(second.roleId),
    ),
  ).toEqual(
    [
      { roleId: reader!.id, type: FlowRoleAccessType.READ },
      { roleId: editor!.id, type: FlowRoleAccessType.UPDATE },
      { roleId: both!.id, type: FlowRoleAccessType.UPDATE },
    ].toSorted((first, second) => first.roleId.localeCompare(second.roleId)),
  );

  const flowContext = await loadFlowContext(
    context,
    createTestActor({ userId: "reader", roleIds: [reader!.id] }),
  );
  expect(flowContext.permissions.get(flow.id)).toEqual({
    canRead: true,
    canUpdate: false,
  });
});
