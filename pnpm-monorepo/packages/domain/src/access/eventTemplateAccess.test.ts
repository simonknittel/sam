import { describe, expect, test } from "vitest";
import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { EVENT_TEMPLATE_ACCESS } from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";
import {
  resolveAccess,
  type AccessItem,
  type AccessViewer,
} from "./resolveAccess.js";

/**
 * The tests of `resolveEventTemplatePermissions()` with the grants in place
 * of the role access rows, with the same expectations. `canView` was
 * `canRead`, `canChangeAccess` was `canManageShares`. The override permission
 * is `event;manage`, the share permission `eventTemplateShare;manage`.
 */

const OWNER_ID = "owner-citizen";

const template = (overrides: Partial<AccessItem> = {}): AccessItem => ({
  ownerId: OWNER_ID,
  deletedAt: null,
  grants: [],
  ...overrides,
});

const viewer = (overrides: Partial<AccessViewer> = {}): AccessViewer => ({
  citizenId: "some-citizen",
  roleIds: new Set(),
  hasOverridePermission: false,
  hasSharePermission: false,
  ...overrides,
});

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

const resolve = (item: AccessItem, currentViewer: AccessViewer) => {
  const { canView, canEdit, canManage, canChangeAccess } = resolveAccess({
    configuration: EVENT_TEMPLATE_ACCESS,
    item,
    viewer: currentViewer,
  });

  return { canView, canEdit, canManage, canChangeAccess };
};

describe("resolve event template access", () => {
  test("grants the owner everything but sharing without the share permission", () => {
    expect(resolve(template(), viewer({ citizenId: OWNER_ID }))).toEqual({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: false,
    });
  });

  test("grants the owner sharing with the share permission", () => {
    expect(
      resolve(
        template(),
        viewer({ citizenId: OWNER_ID, hasSharePermission: true }),
      ),
    ).toEqual({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
    });
  });

  test("grants view only for a View grant", () => {
    expect(
      resolve(
        template({ grants: [roleGrant("member", AccessLevel.View)] }),
        viewer({ roleIds: new Set(["member"]) }),
      ),
    ).toEqual({
      canView: true,
      canEdit: false,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("an Edit grant implies view but no sharing or deletion", () => {
    expect(
      resolve(
        template({ grants: [roleGrant("member", AccessLevel.Edit)] }),
        viewer({
          roleIds: new Set(["member"]),
          /** Holding the permission does not extend a grant */
          hasSharePermission: true,
        }),
      ),
    ).toEqual({
      canView: true,
      canEdit: true,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("ignores grants for roles the viewer does not hold", () => {
    expect(
      resolve(
        template({ grants: [roleGrant("officer", AccessLevel.Edit)] }),
        viewer({ roleIds: new Set(["member"]) }),
      ),
    ).toEqual({
      canView: false,
      canEdit: false,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("`event;manage` gets everything on a foreign personal template", () => {
    expect(
      resolve(template(), viewer({ hasOverridePermission: true })),
    ).toEqual({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
    });
  });

  test("a deleted template grants nothing to a shared role", () => {
    expect(
      resolve(
        template({
          deletedAt: new Date(),
          grants: [roleGrant("member", AccessLevel.Edit)],
        }),
        viewer({ roleIds: new Set(["member"]) }),
      ),
    ).toEqual({
      canView: false,
      canEdit: false,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("a deleted template stays manageable by its owner, for the restore", () => {
    expect(
      resolve(
        template({ deletedAt: new Date() }),
        viewer({ citizenId: OWNER_ID }),
      ),
    ).toEqual({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: false,
    });
  });

  test("a deleted template stays manageable by `event;manage`", () => {
    expect(
      resolve(
        template({ deletedAt: new Date() }),
        viewer({ hasOverridePermission: true }),
      ),
    ).toEqual({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
    });
  });

  test("the creator loses access once ownership moved on", () => {
    expect(
      resolve(
        template({ ownerId: "new-owner" }),
        viewer({ citizenId: OWNER_ID, hasSharePermission: true }),
      ),
    ).toEqual({
      canView: false,
      canEdit: false,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("a session without a citizen never owns a template", () => {
    expect(
      resolve(template({ ownerId: null }), viewer({ citizenId: null })),
    ).toEqual({
      canView: false,
      canEdit: false,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("the owner and `event;manage` transfer the owner without the share permission", () => {
    const transfer = (currentViewer: AccessViewer) =>
      resolveAccess({
        configuration: EVENT_TEMPLATE_ACCESS,
        item: template(),
        viewer: currentViewer,
      }).canTransferOwner;

    expect(transfer(viewer({ citizenId: OWNER_ID }))).toBe(true);
    expect(transfer(viewer({ hasOverridePermission: true }))).toBe(true);
    expect(transfer(viewer({ hasSharePermission: true }))).toBe(false);
  });

  test("a Manage grant edits and manages, changes the access only with the share permission and never transfers", () => {
    const managedTemplate = template({
      grants: [roleGrant("officer", AccessLevel.Manage)],
    });
    const asManager = (hasSharePermission: boolean) =>
      resolveAccess({
        configuration: EVENT_TEMPLATE_ACCESS,
        item: managedTemplate,
        viewer: viewer({ roleIds: new Set(["officer"]), hasSharePermission }),
      });

    expect(asManager(false)).toMatchObject({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: false,
      canTransferOwner: false,
    });
    expect(asManager(true)).toMatchObject({
      canManage: true,
      canChangeAccess: true,
      canTransferOwner: false,
    });
  });

  test("a deleted template gives nothing to a Manage grant", () => {
    expect(
      resolve(
        template({
          deletedAt: new Date(),
          grants: [roleGrant("officer", AccessLevel.Manage)],
        }),
        viewer({ roleIds: new Set(["officer"]), hasSharePermission: true }),
      ),
    ).toEqual({
      canView: false,
      canEdit: false,
      canManage: false,
      canChangeAccess: false,
    });
  });
});
