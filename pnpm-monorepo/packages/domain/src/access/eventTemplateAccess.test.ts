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
 * The rules of the templates that `resolveAccess.test.ts` does not have:
 * the share permission (`eventTemplateShare;manage`) and the access to a
 * deleted template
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
  test("the owner changes the access only with the share permission", () => {
    expect(resolve(template(), viewer({ citizenId: OWNER_ID }))).toEqual({
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: false,
    });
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

  test("the share permission does not extend an Edit grant", () => {
    expect(
      resolve(
        template({ grants: [roleGrant("member", AccessLevel.Edit)] }),
        viewer({ roleIds: new Set(["member"]), hasSharePermission: true }),
      ),
    ).toEqual({
      canView: true,
      canEdit: true,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("a Manage grant changes the access only with the share permission and never transfers", () => {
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

  test("the owner and `event;manage` transfer the owner, the share permission alone does not", () => {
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

  test("a deleted template keeps only the owner and `event;manage`, for the restore", () => {
    const deletedTemplate = template({
      deletedAt: new Date(),
      grants: [roleGrant("officer", AccessLevel.Manage)],
    });

    expect(
      resolve(deletedTemplate, viewer({ citizenId: OWNER_ID })).canManage,
    ).toBe(true);
    expect(
      resolve(deletedTemplate, viewer({ hasOverridePermission: true }))
        .canManage,
    ).toBe(true);
    expect(
      resolve(
        deletedTemplate,
        viewer({ roleIds: new Set(["officer"]), hasSharePermission: true }),
      ).canView,
    ).toBe(false);
  });
});
