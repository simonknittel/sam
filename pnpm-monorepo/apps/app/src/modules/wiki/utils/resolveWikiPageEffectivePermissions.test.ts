import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import {
  AccessGranteeKind,
  AccessLevel,
  type AccessGrant,
  type WikiPageAccessRole,
  type WikiPageAccessSource,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  resolveWikiPageEffectivePermissions,
  WikiPageAccessReason,
} from "./resolveWikiPageEffectivePermissions";

const page = (
  overrides: Partial<WikiPageAccessSource> & { id: string },
): WikiPageAccessSource => ({
  parentId: null,
  ownerId: null,
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
  imageUploadability: WikiPageUploadability.RESTRICTED,
  attachmentUploadability: WikiPageUploadability.RESTRICTED,
  grants: [],
  ...overrides,
});

const role = (
  id: string,
  overrides: Partial<WikiPageAccessRole> = {},
): WikiPageAccessRole => ({
  id,
  effectiveRoleIds: [id],
  hasOverridePermission: false,
  ...overrides,
});

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

const titles: Record<string, string> = {
  root: "Flotte",
  child: "Einsatzplanung",
};

const resolve = (
  pages: WikiPageAccessSource[],
  roles: WikiPageAccessRole[],
  pageId: string,
  options: Partial<
    Parameters<typeof resolveWikiPageEffectivePermissions>[3]
  > = {},
) =>
  resolveWikiPageEffectivePermissions(pages, roles, pageId, {
    owner: null,
    titleOf: (id) => titles[id],
    ...options,
  });

const owner = { id: "owner", handle: "simon", deletedAt: null };

const tiers = (canRead: boolean, canEdit: boolean, canAdmin: boolean) => ({
  canRead,
  canEdit,
  canAdmin,
});

describe("resolve wiki page effective permissions", () => {
  test("lists each entry once, in the group of its highest tier", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "owner",
        grants: [
          roleGrant("reader", AccessLevel.View),
          roleGrant("editor", AccessLevel.Edit),
          roleGrant("manager", AccessLevel.Manage),
        ],
      }),
    ];

    const result = resolve(
      pages,
      [
        role("reader"),
        role("editor"),
        role("manager"),
        role("wiki-admin", { hasOverridePermission: true }),
      ],
      "root",
      { owner },
    );

    expect(result).toEqual([
      {
        reason: WikiPageAccessReason.SelectedRole,
        entries: [
          { roleId: "reader", note: undefined, ...tiers(true, false, false) },
          { roleId: "editor", note: undefined, ...tiers(true, true, false) },
        ],
      },
      {
        reason: WikiPageAccessReason.Owner,
        entries: [
          { citizen: owner, note: undefined, ...tiers(true, true, true) },
        ],
      },
      {
        reason: WikiPageAccessReason.Manager,
        entries: [
          { roleId: "manager", note: undefined, ...tiers(true, true, true) },
        ],
      },
      {
        reason: WikiPageAccessReason.WikiManager,
        entries: [
          { roleId: "wiki-admin", note: undefined, ...tiers(true, true, true) },
        ],
      },
    ]);
  });

  test("the owner is the only individual and holds every tier", () => {
    const pages = [
      page({ id: "root", ownerId: "owner" }),
      page({ id: "child", parentId: "root" }),
    ];

    const result = resolve(pages, [], "child", {
      owner,
      ownerInheritedFrom: "Flotte",
    });

    expect(result).toEqual([
      {
        reason: WikiPageAccessReason.Owner,
        entries: [
          { citizen: owner, note: 'von "Flotte"', ...tiers(true, true, true) },
        ],
      },
    ]);
  });

  test("managers of ancestors say which page they come from", () => {
    const pages = [
      page({
        id: "root",
        grants: [
          roleGrant("manager", AccessLevel.Manage),
          roleGrant("own-manager", AccessLevel.View),
        ],
      }),
      page({
        id: "child",
        parentId: "root",
        grants: [roleGrant("own-manager", AccessLevel.Manage)],
      }),
    ];

    const result = resolve(
      pages,
      [
        role("manager"),
        role("own-manager"),
        role("wiki-admin", { hasOverridePermission: true }),
      ],
      "child",
    );

    expect(result).toEqual([
      {
        reason: WikiPageAccessReason.Manager,
        entries: [
          {
            roleId: "manager",
            note: 'von "Flotte"',
            ...tiers(true, true, true),
          },
          {
            roleId: "own-manager",
            note: undefined,
            ...tiers(true, true, true),
          },
        ],
      },
      {
        reason: WikiPageAccessReason.WikiManager,
        entries: [{ roleId: "wiki-admin", ...tiers(true, true, true) }],
      },
    ]);
  });

  test("a tier open to everyone replaces the roles that get nothing more", () => {
    const pages = [
      page({
        id: "root",
        visibility: WikiPageVisibility.PUBLIC,
        grants: [
          roleGrant("reader", AccessLevel.View),
          roleGrant("editor", AccessLevel.Edit),
        ],
      }),
    ];

    const result = resolve(pages, [role("reader"), role("editor")], "root");

    expect(result).toEqual([
      {
        reason: WikiPageAccessReason.Everybody,
        entries: [
          { label: "Alle mit Wiki-Zugriff", ...tiers(true, false, false) },
        ],
      },
      {
        reason: WikiPageAccessReason.SelectedRole,
        entries: [
          { roleId: "editor", note: undefined, ...tiers(true, true, false) },
        ],
      },
    ]);
  });

  test("inherited grants say which page they come from", () => {
    const pages = [
      page({
        id: "root",
        grants: [roleGrant("reader", AccessLevel.View)],
      }),
      page({
        id: "child",
        parentId: "root",
        visibility: WikiPageVisibility.INHERIT,
        editability: WikiPageEditability.INHERIT,
      }),
    ];

    const result = resolve(pages, [role("reader")], "child");

    expect(result).toEqual([
      {
        reason: WikiPageAccessReason.SelectedRole,
        entries: [
          {
            roleId: "reader",
            note: 'geerbt von "Flotte"',
            ...tiers(true, false, false),
          },
        ],
      },
    ]);
  });

  test("roles kept out by the parent don't show up", () => {
    const pages = [
      page({
        id: "root",
        grants: [roleGrant("reader", AccessLevel.View)],
      }),
      page({
        id: "child",
        parentId: "root",
        grants: [roleGrant("outsider", AccessLevel.View)],
      }),
    ];

    const result = resolve(pages, [role("reader"), role("outsider")], "child");

    expect(result).toEqual([]);
  });
});
