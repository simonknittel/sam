import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { describe, expect, test } from "vitest";
import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";
import {
  findWikiPageReaderRoleIds,
  resolveWikiPageAccess,
  type WikiPageAccessSource,
  type WikiPageAccessViewer,
} from "./wikiPageAccess.js";

/**
 * The tests of `resolveWikiPagePermissions()` with the grants in place of the
 * role access rows, with the same expectations
 */

const page = (
  overrides: Partial<WikiPageAccessSource> & { id: string },
): WikiPageAccessSource => ({
  parentId: null,
  ownerId: null,
  visibility: WikiPageVisibility.INHERIT,
  editability: WikiPageEditability.INHERIT,
  imageUploadability: WikiPageUploadability.INHERIT,
  attachmentUploadability: WikiPageUploadability.INHERIT,
  grants: [],
  ...overrides,
});

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

const EVERYONE_VIEW_GRANT: AccessGrant = {
  grantee: { kind: AccessGranteeKind.Everyone },
  level: AccessLevel.View,
};

/** Both tiers RESTRICTED without grants: a "private" page (owner only) */
const restrictedToOwner = {
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
} as const;

const viewer = (
  overrides: Partial<WikiPageAccessViewer> = {},
): WikiPageAccessViewer => ({
  citizenId: "viewer",
  roleIds: new Set(),
  hasOverridePermission: false,
  ...overrides,
});

describe("resolve wiki page access", () => {
  test("a viewer with wiki;manage gets all tiers on a foreign private page and on its private child page", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
      }),
      page({ id: "child", parentId: "root", ...restrictedToOwner }),
    ] as const;

    const result = resolveWikiPageAccess(
      pages,
      viewer({ hasOverridePermission: true }),
    );

    for (const id of ["root", "child"]) {
      expect(result.get(id)).toMatchObject({
        canRead: true,
        canEdit: true,
        canAdmin: true,
      });
    }
  });

  test("public pages are readable but not editable by plain readers", () => {
    const pages = [
      page({
        id: "1",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [EVERYONE_VIEW_GRANT],
      }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer());

    expect(result.get("1")).toMatchObject({
      canRead: true,
      canEdit: false,
      canAdmin: false,
    });
  });

  test("restricted visibility requires a matching role", () => {
    const pages = [
      page({
        id: "1",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [roleGrant("role-a", AccessLevel.View)],
      }),
    ] as const;

    const withRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a"]) }),
    );
    const withoutRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-b"]) }),
    );

    expect(withRole.get("1")).toMatchObject({ canRead: true, canEdit: false });
    expect(withoutRole.get("1")).toMatchObject({ canRead: false });
  });

  test("restricted without grants behaves as private: only the owner", () => {
    const pages = [
      page({
        id: "1",
        ownerId: "owner",
        ...restrictedToOwner,
      }),
    ] as const;

    const asOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner" }),
    );
    const asStranger = resolveWikiPageAccess(pages, viewer());

    expect(asOwner.get("1")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: true,
    });
    expect(asStranger.get("1")).toMatchObject({
      canRead: false,
      canEdit: false,
      canAdmin: false,
    });
  });

  test("restricted implicitly includes the source page's owner on inheriting descendants", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "owner-a",
        ...restrictedToOwner,
      }),
      page({ id: "child", parentId: "root", ownerId: "owner-b" }),
    ] as const;

    const asA = resolveWikiPageAccess(pages, viewer({ citizenId: "owner-a" }));
    const asStranger = resolveWikiPageAccess(pages, viewer());

    expect(asA.get("child")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: true,
    });
    expect(asStranger.get("child")).toMatchObject({ canRead: false });
  });

  test("ownership is inherited from the nearest ancestor with an explicit owner", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "owner-a",
        ...restrictedToOwner,
      }),
      page({ id: "child", parentId: "root" }),
      page({ id: "grandchild", parentId: "child" }),
    ] as const;

    const asOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner-a" }),
    );
    const asStranger = resolveWikiPageAccess(pages, viewer());

    expect(asOwner.get("grandchild")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: true,
      ownerSourceId: "root",
      effectiveOwnerId: "owner-a",
    });
    expect(asStranger.get("grandchild")).toMatchObject({ canRead: false });
  });

  test("an explicit owner overrides inherited ownership", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "owner-a",
        ...restrictedToOwner,
        // owner-b reaches the root through this role, so the parent gate
        // lets their ownership of the child subtree take effect
        grants: [roleGrant("role-b", AccessLevel.View)],
      }),
      page({ id: "child", parentId: "root", ownerId: "owner-b" }),
      page({ id: "grandchild", parentId: "child" }),
    ] as const;

    const asB = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner-b", roleIds: new Set(["role-b"]) }),
    );

    expect(asB.get("child")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: true,
      effectiveOwnerId: "owner-b",
    });
    expect(asB.get("grandchild")).toMatchObject({
      canRead: true,
      effectiveOwnerId: "owner-b",
    });
    expect(asB.get("root")).toMatchObject({
      canRead: true,
      canAdmin: false,
    });
  });

  test("a root without an owner is only accessible via wiki;manage", () => {
    const pages = [
      page({
        id: "root",
        ownerId: null,
        ...restrictedToOwner,
      }),
      page({ id: "child", parentId: "root" }),
    ] as const;

    const asStranger = resolveWikiPageAccess(pages, viewer());
    const asManager = resolveWikiPageAccess(
      pages,
      viewer({ hasOverridePermission: true }),
    );

    expect(asStranger.get("root")).toMatchObject({
      canRead: false,
      effectiveOwnerId: null,
    });
    expect(asStranger.get("child")).toMatchObject({ canRead: false });
    expect(asManager.get("root")).toMatchObject({ canRead: true });
  });

  test("INHERIT resolves against the nearest ancestor with an explicit setting", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [roleGrant("role-a", AccessLevel.View)],
      }),
      page({ id: "child", parentId: "root", ownerId: "someone-else" }),
      page({
        id: "grandchild",
        parentId: "child",
        ownerId: "someone-else",
      }),
    ] as const;

    const withRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a"]) }),
    );
    const withoutRole = resolveWikiPageAccess(pages, viewer());

    expect(withRole.get("grandchild")).toMatchObject({
      canRead: true,
      visibilitySourceId: "root",
    });
    expect(withoutRole.get("grandchild")).toMatchObject({ canRead: false });
    expect(withoutRole.get("child")).toMatchObject({ canRead: false });
  });

  test("a child page cannot widen read access", () => {
    // An "everyone" grant below a restricted page gives only the readers of
    // the parent page, like PUBLIC on a child page before
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [roleGrant("role-a", AccessLevel.View)],
      }),
      page({
        id: "public-child",
        parentId: "root",
        ownerId: "someone-else",
        visibility: WikiPageVisibility.RESTRICTED,
        grants: [EVERYONE_VIEW_GRANT],
      }),
      page({
        id: "restricted-child",
        parentId: "root",
        ownerId: "someone-else",
        visibility: WikiPageVisibility.RESTRICTED,
        grants: [roleGrant("role-b", AccessLevel.View)],
      }),
    ] as const;

    const asStranger = resolveWikiPageAccess(pages, viewer());
    const withParentRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a"]) }),
    );
    const withChildRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-b"]) }),
    );
    const withBothRoles = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a", "role-b"]) }),
    );

    expect(asStranger.get("public-child")).toMatchObject({ canRead: false });
    expect(withParentRole.get("public-child")).toMatchObject({ canRead: true });
    expect(withParentRole.get("restricted-child")).toMatchObject({
      canRead: false,
    });
    expect(withChildRole.get("restricted-child")).toMatchObject({
      canRead: false,
    });
    expect(withBothRoles.get("restricted-child")).toMatchObject({
      canRead: true,
    });
  });

  test("managers of a page keep all tiers on its whole subtree", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "owner-a",
        ...restrictedToOwner,
        grants: [roleGrant("role-admin", AccessLevel.Manage)],
      }),
      page({
        id: "child",
        parentId: "root",
        // An own owner and an own manager role must not cut the root off
        ownerId: "owner-b",
        ...restrictedToOwner,
        grants: [roleGrant("role-other-admin", AccessLevel.Manage)],
      }),
      page({ id: "grandchild", parentId: "child", ...restrictedToOwner }),
    ] as const;

    const asRootOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner-a" }),
    );
    const asRootAdminRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-admin"]) }),
    );
    const asChildAdminRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-other-admin"]) }),
    );

    for (const result of [asRootOwner, asRootAdminRole]) {
      expect(result.get("child")).toMatchObject({
        canRead: true,
        canEdit: true,
        canAdmin: true,
      });
      expect(result.get("grandchild")).toMatchObject({
        canRead: true,
        canEdit: true,
        canAdmin: true,
      });
    }

    expect(asChildAdminRole.get("root")).toMatchObject({
      canRead: false,
      canAdmin: false,
    });
    expect(asChildAdminRole.get("child")).toMatchObject({
      canRead: false,
      canAdmin: false,
    });
    expect(asChildAdminRole.get("grandchild")).toMatchObject({
      canRead: false,
      canAdmin: false,
    });
  });

  test("a page grants nothing to someone who cannot read its parent", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
      }),
      page({
        id: "editable-child",
        parentId: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [
          roleGrant("role-a", AccessLevel.Edit),
          roleGrant("role-b", AccessLevel.Manage),
        ],
      }),
      page({
        id: "owned-child",
        parentId: "root",
        ownerId: "owner-b",
        ...restrictedToOwner,
      }),
      page({
        id: "open-child",
        parentId: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        editability: WikiPageEditability.ALL,
        grants: [EVERYONE_VIEW_GRANT],
      }),
    ] as const;

    const asEditor = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a"]) }),
    );
    const asChildManager = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-b"]) }),
    );
    const asChildOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner-b" }),
    );
    const asStranger = resolveWikiPageAccess(pages, viewer());

    for (const [result, pageId] of [
      [asEditor, "editable-child"],
      [asChildManager, "editable-child"],
      [asChildOwner, "owned-child"],
      [asStranger, "open-child"],
    ] as const) {
      expect(result.get(pageId)).toMatchObject({
        canRead: false,
        canEdit: false,
        canAdmin: false,
      });
    }
  });

  test("the parent gate lets through what the parent grants", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [roleGrant("role-reader", AccessLevel.View)],
      }),
      page({
        id: "child",
        parentId: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [roleGrant("role-reader", AccessLevel.Edit)],
      }),
    ] as const;

    const result = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-reader"]) }),
    );

    expect(result.get("child")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: false,
    });
  });

  test.for([
    [AccessLevel.View, { canRead: true, canEdit: false, canAdmin: false }],
    [AccessLevel.Edit, { canRead: true, canEdit: true, canAdmin: false }],
    [AccessLevel.Manage, { canRead: true, canEdit: true, canAdmin: true }],
  ] as const)(
    "a role with %s access gets this tier and the lower tiers",
    ([level, expected]) => {
      const pages = [
        page({
          id: "1",
          ownerId: "someone-else",
          ...restrictedToOwner,
          grants: [roleGrant("role-a", level)],
        }),
      ] as const;

      const result = resolveWikiPageAccess(
        pages,
        viewer({ roleIds: new Set(["role-a"]) }),
      );

      expect(result.get("1")).toMatchObject(expected);
    },
  );

  test("editability ALL means everyone who may read, not everyone with wiki access", () => {
    const pages = [
      page({
        id: "restricted",
        ownerId: "someone-else",
        ...restrictedToOwner,
        editability: WikiPageEditability.ALL,
        grants: [roleGrant("role-a", AccessLevel.View)],
      }),
      page({
        id: "public",
        ownerId: "someone-else",
        ...restrictedToOwner,
        editability: WikiPageEditability.ALL,
        grants: [EVERYONE_VIEW_GRANT],
      }),
    ] as const;

    const withRole = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a"]) }),
    );
    const withoutRole = resolveWikiPageAccess(pages, viewer());

    expect(withRole.get("restricted")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: false,
    });
    expect(withoutRole.get("restricted")).toMatchObject({
      canRead: false,
      canEdit: false,
    });
    expect(withoutRole.get("public")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
  });

  test("a page resolved before its parent sees the parent's own grants", () => {
    // Regression: read, edit and admin of one page must not be mistaken for
    // a cycle when the parent's read is requested through a descendant.
    const pages = [
      page({
        id: "child",
        ownerId: "someone-else",
        visibility: WikiPageVisibility.INHERIT,
        editability: WikiPageEditability.INHERIT,
      }),
      page({
        id: "parent",
        ownerId: "someone-else",
        ...restrictedToOwner,
        editability: WikiPageEditability.RESTRICTED,
        grants: [roleGrant("role-a", AccessLevel.Edit)],
      }),
    ] as const;
    // The child is listed first on purpose — that is what triggered the bug
    const withChildFirst = [pages[0], { ...pages[1], parentId: null }] as const;
    const withParent = [
      { ...withChildFirst[0], parentId: "parent" },
      withChildFirst[1],
    ] as const;

    const result = resolveWikiPageAccess(
      withParent,
      viewer({ roleIds: new Set(["role-a"]) }),
    );

    expect(result.get("parent")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
    expect(result.get("child")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
  });

  test("a fully-INHERIT chain falls back to most restrictive", () => {
    const pages = [
      page({ id: "root", ownerId: "owner" }),
      page({ id: "child", parentId: "root", ownerId: "owner" }),
    ] as const;

    const asOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner" }),
    );
    const asStranger = resolveWikiPageAccess(pages, viewer());

    expect(asOwner.get("child")).toMatchObject({ canRead: true });
    expect(asStranger.get("root")).toMatchObject({ canRead: false });
    expect(asStranger.get("child")).toMatchObject({ canRead: false });
  });

  test("parent cycles resolve without hanging and deny strangers", () => {
    const pages = [
      page({ id: "a", parentId: "b", ownerId: "someone-else" }),
      page({ id: "b", parentId: "a", ownerId: "someone-else" }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer());

    expect(result.get("a")).toMatchObject({ canRead: false });
    expect(result.get("b")).toMatchObject({ canRead: false });
  });

  test("viewers without a citizen never match owner-based grants", () => {
    const pages = [
      page({
        id: "1",
        ownerId: null,
        ...restrictedToOwner,
        grants: [EVERYONE_VIEW_GRANT],
      }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer({ citizenId: null }));

    expect(result.get("1")).toMatchObject({
      canRead: true,
      canEdit: false,
      canAdmin: false,
    });
  });

  test("source ids point at the page supplying each effective setting", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [EVERYONE_VIEW_GRANT],
      }),
      page({
        id: "child",
        parentId: "root",
        ownerId: "someone-else",
        editability: WikiPageEditability.ALL,
      }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer());

    expect(result.get("child")).toMatchObject({
      visibilitySourceId: "root",
      editabilitySourceId: "child",
    });
  });
});

describe("upload access", () => {
  /** Readable and therefore editable by everyone, owned by someone else */
  const editableByAll = {
    ownerId: "someone-else",
    ...restrictedToOwner,
    editability: WikiPageEditability.ALL,
    grants: [EVERYONE_VIEW_GRANT],
  } as const;

  test("a fully-INHERIT chain restricts uploads to admins", () => {
    const pages = [
      page({ id: "root", ...editableByAll }),
      page({ id: "child", parentId: "root" }),
    ] as const;

    const asEditor = resolveWikiPageAccess(pages, viewer());
    const asAdmin = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "someone-else" }),
    );

    expect(asEditor.get("child")).toMatchObject({
      canEdit: true,
      canUploadImages: false,
      canUploadAttachments: false,
    });
    expect(asAdmin.get("child")).toMatchObject({
      canAdmin: true,
      canUploadImages: true,
      canUploadAttachments: true,
    });
  });

  test("EDITORS opens the kind to everyone with edit permission — independently per kind", () => {
    const pages = [
      page({
        id: "1",
        ...editableByAll,
        imageUploadability: WikiPageUploadability.EDITORS,
        attachmentUploadability: WikiPageUploadability.RESTRICTED,
      }),
      page({
        id: "2",
        ...editableByAll,
        imageUploadability: WikiPageUploadability.RESTRICTED,
        attachmentUploadability: WikiPageUploadability.EDITORS,
      }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer());

    expect(result.get("1")).toMatchObject({
      canUploadImages: true,
      canUploadAttachments: false,
    });
    expect(result.get("2")).toMatchObject({
      canUploadImages: false,
      canUploadAttachments: true,
    });
  });

  test("uploading implies editing: readers get nothing from EDITORS", () => {
    const pages = [
      page({
        id: "1",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [EVERYONE_VIEW_GRANT],
        imageUploadability: WikiPageUploadability.EDITORS,
        attachmentUploadability: WikiPageUploadability.EDITORS,
      }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer());

    expect(result.get("1")).toMatchObject({
      canRead: true,
      canEdit: false,
      canUploadImages: false,
      canUploadAttachments: false,
    });
  });

  test("INHERIT resolves against the nearest ancestor, nearest setting wins", () => {
    const pages = [
      page({
        id: "root",
        ...editableByAll,
        imageUploadability: WikiPageUploadability.EDITORS,
      }),
      page({ id: "child", parentId: "root" }),
      page({
        id: "grandchild",
        parentId: "child",
        imageUploadability: WikiPageUploadability.RESTRICTED,
      }),
    ] as const;

    const result = resolveWikiPageAccess(pages, viewer());

    expect(result.get("child")).toMatchObject({
      canUploadImages: true,
      imageUploadabilitySourceId: "root",
      attachmentUploadabilitySourceId: "root",
    });
    expect(result.get("grandchild")).toMatchObject({
      canUploadImages: false,
      imageUploadabilitySourceId: "grandchild",
    });
  });

  test("wiki;manage, the effective owner and a page admin through a role may upload under RESTRICTED", () => {
    const pages = [
      page({
        id: "1",
        ownerId: "owner",
        ...restrictedToOwner,
        imageUploadability: WikiPageUploadability.RESTRICTED,
        attachmentUploadability: WikiPageUploadability.RESTRICTED,
        grants: [roleGrant("role-a", AccessLevel.Manage)],
      }),
    ] as const;

    const asManager = resolveWikiPageAccess(
      pages,
      viewer({ hasOverridePermission: true }),
    );
    const asOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner" }),
    );
    const asRoleAdmin = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-a"]) }),
    );

    expect(asManager.get("1")).toMatchObject({
      canUploadImages: true,
      canUploadAttachments: true,
    });
    expect(asOwner.get("1")).toMatchObject({
      canUploadImages: true,
      canUploadAttachments: true,
    });
    expect(asRoleAdmin.get("1")).toMatchObject({
      canAdmin: true,
      canUploadImages: true,
      canUploadAttachments: true,
    });
  });
});

describe("the new rules of the wiki access", () => {
  test("a citizen grant works like a role grant", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [
          {
            grantee: { kind: AccessGranteeKind.Citizen, citizenId: "viewer" },
            level: AccessLevel.Edit,
          },
        ],
      }),
    ] as const;

    expect(resolveWikiPageAccess(pages, viewer()).get("root")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: false,
    });
    expect(
      resolveWikiPageAccess(pages, viewer({ citizenId: "other" })).get("root"),
    ).toMatchObject({ canRead: false });
  });

  test("only the effective owner and wiki;manage transfer the owner, the managers change the access", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "owner-a",
        ...restrictedToOwner,
        grants: [
          roleGrant("role-admin", AccessLevel.Manage),
          roleGrant("role-b", AccessLevel.View),
        ],
      }),
      page({ id: "inheriting-child", parentId: "root" }),
      page({ id: "owned-child", parentId: "root", ownerId: "owner-b" }),
    ] as const;

    const asRootOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner-a" }),
    );
    const asChildOwner = resolveWikiPageAccess(
      pages,
      viewer({ citizenId: "owner-b", roleIds: new Set(["role-b"]) }),
    );
    const asRoleAdmin = resolveWikiPageAccess(
      pages,
      viewer({ roleIds: new Set(["role-admin"]) }),
    );
    const asWikiManager = resolveWikiPageAccess(
      pages,
      viewer({ hasOverridePermission: true }),
    );

    expect(asRootOwner.get("inheriting-child")).toMatchObject({
      canChangeAccess: true,
      canTransferOwner: true,
    });
    expect(asRootOwner.get("owned-child")).toMatchObject({
      canChangeAccess: true,
      canTransferOwner: false,
    });
    expect(asChildOwner.get("owned-child")).toMatchObject({
      canChangeAccess: true,
      canTransferOwner: true,
    });
    expect(asRoleAdmin.get("root")).toMatchObject({
      canChangeAccess: true,
      canTransferOwner: false,
    });
    expect(asWikiManager.get("owned-child")).toMatchObject({
      canChangeAccess: true,
      canTransferOwner: true,
    });
  });

  test("the reader roles of a page come from the same rules", () => {
    const pages = [
      page({
        id: "root",
        ownerId: "someone-else",
        ...restrictedToOwner,
        grants: [roleGrant("member", AccessLevel.View)],
      }),
    ] as const;

    expect(
      findWikiPageReaderRoleIds(
        pages,
        [
          {
            id: "member",
            effectiveRoleIds: ["member"],
            hasOverridePermission: false,
          },
          {
            id: "senior",
            effectiveRoleIds: ["senior", "member"],
            hasOverridePermission: false,
          },
          {
            id: "guest",
            effectiveRoleIds: ["guest"],
            hasOverridePermission: false,
          },
          {
            id: "admin",
            effectiveRoleIds: ["admin"],
            hasOverridePermission: true,
          },
        ],
        "root",
      ),
    ).toEqual(new Set(["member", "senior", "admin"]));
  });
});
