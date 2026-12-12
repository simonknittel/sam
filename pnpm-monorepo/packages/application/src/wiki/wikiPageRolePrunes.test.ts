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
import { collectWikiPageRolePrunes } from "./wikiPageRolePrunes.js";

const page = (
  overrides: Partial<WikiPageAccessSource> & { id: string },
): WikiPageAccessSource => ({
  parentId: null,
  ownerId: "owner",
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

const read = (roleId: string) => roleGrant(roleId, AccessLevel.View);

describe("collect wiki page role prunes", () => {
  test("drops read roles the parent locks out and keeps the rest", () => {
    const pages = [
      page({ id: "root", grants: [read("a")] }),
      page({
        id: "child",
        parentId: "root",
        grants: [read("a"), read("b")],
      }),
    ];

    const prunes = collectWikiPageRolePrunes(
      pages,
      [role("a"), role("b")],
      ["child"],
    );

    expect(prunes).toEqual([{ pageId: "child", roleIds: ["b"] }]);
  });

  test("a single pass reaches dead grants further down the chain", () => {
    const pages = [
      page({ id: "root", grants: [read("a")] }),
      page({ id: "child", parentId: "root", grants: [read("b")] }),
      page({ id: "grandchild", parentId: "child", grants: [read("b")] }),
    ];

    const prunes = collectWikiPageRolePrunes(
      pages,
      [role("a"), role("b")],
      ["child", "grandchild"],
    );

    expect(prunes).toEqual([
      { pageId: "child", roleIds: ["b"] },
      { pageId: "grandchild", roleIds: ["b"] },
    ]);
  });

  test("inherited roles count as access to the parent", () => {
    const pages = [
      page({ id: "root", grants: [read("a")] }),
      page({ id: "child", parentId: "root", grants: [read("b")] }),
    ];

    const prunes = collectWikiPageRolePrunes(
      pages,
      [role("a"), role("b", { effectiveRoleIds: ["b", "a"] })],
      ["child"],
    );

    expect(prunes).toEqual([]);
  });

  test("roles reaching the parent by other means are kept", () => {
    const pages = [
      page({
        id: "root",
        grants: [
          roleGrant("editor", AccessLevel.Edit),
          roleGrant("manager", AccessLevel.Manage),
        ],
      }),
      page({
        id: "child",
        parentId: "root",
        grants: [read("editor"), read("manager"), read("wiki-admin")],
      }),
    ];

    const prunes = collectWikiPageRolePrunes(
      pages,
      [
        role("editor"),
        role("manager"),
        role("wiki-admin", { hasOverridePermission: true }),
      ],
      ["child"],
    );

    expect(prunes).toEqual([]);
  });

  test("top-level pages are never pruned", () => {
    const pages = [page({ id: "root", grants: [read("a")] })];

    const prunes = collectWikiPageRolePrunes(pages, [role("a")], ["root"]);

    expect(prunes).toEqual([]);
  });

  test("a page inheriting its visibility keeps its unused read roles", () => {
    // The role list is inactive while the page inherits, but it is not dead:
    // switching the page back to RESTRICTED must not silently lose it.
    const pages = [
      page({ id: "root", grants: [read("a")] }),
      page({
        id: "child",
        parentId: "root",
        visibility: WikiPageVisibility.INHERIT,
        grants: [read("a")],
      }),
    ];

    const prunes = collectWikiPageRolePrunes(pages, [role("a")], ["child"]);

    expect(prunes).toEqual([]);
  });

  test("edit and manage grants are pruned by the same rule", () => {
    const pages = [
      page({ id: "root", grants: [read("a")] }),
      page({
        id: "child",
        parentId: "root",
        grants: [
          roleGrant("b", AccessLevel.Edit),
          roleGrant("c", AccessLevel.Manage),
          read("a"),
        ],
      }),
    ];

    const prunes = collectWikiPageRolePrunes(
      pages,
      [role("a"), role("b"), role("c")],
      ["child"],
    );

    expect(prunes).toEqual([{ pageId: "child", roleIds: ["b", "c"] }]);
  });

  test("a page whose parent is missing is left alone", () => {
    // The resolver treats a broken chain like a top-level page, so pruning
    // must not read it as "the parent grants nothing" and wipe the lists.
    const pages = [
      page({ id: "orphan", parentId: "gone", grants: [read("a")] }),
    ];

    const prunes = collectWikiPageRolePrunes(pages, [role("a")], ["orphan"]);

    expect(prunes).toEqual([]);
  });
});
