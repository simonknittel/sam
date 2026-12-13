import { describe, expect, test } from "vitest";
import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { FLOW_ACCESS } from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";
import {
  resolveAccess,
  type AccessItem,
  type AccessViewer,
} from "./resolveAccess.js";

/** The rules of the career flows (see `FLOW_ACCESS`) */

const flow = (overrides: Partial<AccessItem> = {}): AccessItem => ({
  ownerId: null,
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
  const { canView, canEdit, canChangeAccess } = resolveAccess({
    configuration: FLOW_ACCESS,
    item,
    viewer: currentViewer,
  });

  return { canView, canEdit, canChangeAccess };
};

const NOTHING = { canView: false, canEdit: false, canChangeAccess: false };

describe("resolve career flow access", () => {
  test("gives nothing without a grant", () => {
    expect(resolve(flow(), viewer({ roleIds: new Set(["member"]) }))).toEqual(
      NOTHING,
    );
  });

  test("a View grant gives only view", () => {
    expect(
      resolve(
        flow({ grants: [roleGrant("member", AccessLevel.View)] }),
        viewer({ roleIds: new Set(["member"]) }),
      ),
    ).toEqual({ canView: true, canEdit: false, canChangeAccess: false });
  });

  test("an Edit grant includes view", () => {
    expect(
      resolve(
        flow({ grants: [roleGrant("editor", AccessLevel.Edit)] }),
        viewer({ roleIds: new Set(["editor"]) }),
      ),
    ).toEqual({ canView: true, canEdit: true, canChangeAccess: false });
  });

  test("ignores the grants of the roles that the viewer does not have", () => {
    expect(
      resolve(
        flow({ grants: [roleGrant("editor", AccessLevel.Edit)] }),
        viewer({ roleIds: new Set(["member"]) }),
      ),
    ).toEqual(NOTHING);
  });

  test("the highest level of several roles wins", () => {
    expect(
      resolve(
        flow({
          grants: [
            roleGrant("member", AccessLevel.View),
            roleGrant("editor", AccessLevel.Edit),
          ],
        }),
        viewer({ roleIds: new Set(["member", "editor"]) }),
      ),
    ).toEqual({ canView: true, canEdit: true, canChangeAccess: false });
  });

  test("career;manage gives view, edit and the change of the access", () => {
    expect(resolve(flow(), viewer({ hasOverridePermission: true }))).toEqual({
      canView: true,
      canEdit: true,
      canChangeAccess: true,
    });
  });

  test("a deleted flow gives nothing, also not to career;manage", () => {
    expect(
      resolve(
        flow({
          deletedAt: new Date("2026-08-21T10:00:00.000Z"),
          grants: [roleGrant("editor", AccessLevel.Edit)],
        }),
        viewer({
          roleIds: new Set(["editor"]),
          hasOverridePermission: true,
        }),
      ),
    ).toEqual(NOTHING);
  });
});
