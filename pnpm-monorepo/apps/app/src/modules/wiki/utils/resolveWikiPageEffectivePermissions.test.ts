import {
  WikiPageAccessType,
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import type {
  WikiPagePermissionSource,
  WikiPermissionRole,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  resolveWikiPageEffectivePermissions,
  WikiPageAccessReason,
} from "./resolveWikiPageEffectivePermissions";

const page = (
  overrides: Partial<WikiPagePermissionSource> & { id: string },
): WikiPagePermissionSource => ({
  parentId: null,
  ownerId: null,
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
  imageUploadability: WikiPageUploadability.RESTRICTED,
  attachmentUploadability: WikiPageUploadability.RESTRICTED,
  roleAccess: [],
  ...overrides,
});

const role = (
  id: string,
  overrides: Partial<WikiPermissionRole> = {},
): WikiPermissionRole => ({
  id,
  effectiveRoleIds: [id],
  hasWikiManage: false,
  ...overrides,
});

const titles: Record<string, string> = {
  root: "Flotte",
  child: "Einsatzplanung",
};

const resolve = (
  pages: WikiPagePermissionSource[],
  roles: WikiPermissionRole[],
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
        roleAccess: [
          { roleId: "reader", type: WikiPageAccessType.READ },
          { roleId: "editor", type: WikiPageAccessType.EDIT },
          { roleId: "manager", type: WikiPageAccessType.ADMIN },
        ],
      }),
    ];

    const result = resolve(
      pages,
      [
        role("reader"),
        role("editor"),
        role("manager"),
        role("wiki-admin", { hasWikiManage: true }),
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
        roleAccess: [
          { roleId: "manager", type: WikiPageAccessType.ADMIN },
          { roleId: "own-manager", type: WikiPageAccessType.READ },
        ],
      }),
      page({
        id: "child",
        parentId: "root",
        roleAccess: [{ roleId: "own-manager", type: WikiPageAccessType.ADMIN }],
      }),
    ];

    const result = resolve(
      pages,
      [
        role("manager"),
        role("own-manager"),
        role("wiki-admin", { hasWikiManage: true }),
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
        roleAccess: [
          { roleId: "reader", type: WikiPageAccessType.READ },
          { roleId: "editor", type: WikiPageAccessType.EDIT },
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
        roleAccess: [{ roleId: "reader", type: WikiPageAccessType.READ }],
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
        roleAccess: [{ roleId: "reader", type: WikiPageAccessType.READ }],
      }),
      page({
        id: "child",
        parentId: "root",
        roleAccess: [{ roleId: "outsider", type: WikiPageAccessType.READ }],
      }),
    ];

    const result = resolve(pages, [role("reader"), role("outsider")], "child");

    expect(result).toEqual([]);
  });
});
