import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { describe, expect, test } from "vitest";
import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind, type AccessGrantee } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";
import {
  BriefingAudienceKind,
  BriefingTier,
  getBriefingAudience,
  getEffectiveBriefingAudience,
  isBriefingAudienceWithin,
  resolveBriefingPageAccess,
  toBriefingPageAccessFields,
  type BriefingAudience,
  type BriefingPageAccessSource,
} from "./briefingPageAccess.js";
import type { EventGroupMemberships } from "./resolveAccess.js";

/**
 * The tests of `resolveEventWikiPagePermissions()` and of the scope rules
 * with the settings and grants in place of the scopes, with the same
 * expectations
 */

const page = (
  overrides: Partial<BriefingPageAccessSource> & { id: string },
): BriefingPageAccessSource => ({
  parentId: null,
  visibility: WikiPageVisibility.INHERIT,
  editability: WikiPageEditability.INHERIT,
  imageUploadability: WikiPageUploadability.INHERIT,
  attachmentUploadability: WikiPageUploadability.INHERIT,
  grants: [],
  ...overrides,
});

const grant = (grantee: AccessGrantee, level: AccessLevel): AccessGrant => ({
  grantee,
  level,
});

const PARTICIPANTS: AccessGrantee = {
  kind: AccessGranteeKind.EventParticipants,
};
const EVENT_VIEWERS: AccessGrantee = { kind: AccessGranteeKind.EventViewers };
const position = (positionId: string | null): AccessGrantee => ({
  kind: AccessGranteeKind.Position,
  positionId,
});

/** Both tiers own and without grants: managers only */
const managersOnly = {
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
} as const;

/**
 * The application builds a briefing context only for the viewers of the
 * event, thus each viewer here is an event viewer
 */
const memberships = (
  overrides: Partial<EventGroupMemberships> = {},
): EventGroupMemberships => ({
  isEventViewer: true,
  isEventParticipant: false,
  isEventManager: false,
  positionScopeIds: new Set(),
  ...overrides,
});

const resolve = (
  pages: readonly BriefingPageAccessSource[],
  currentMemberships: EventGroupMemberships,
  frozen = false,
  participationEnabled = true,
) =>
  resolveBriefingPageAccess(
    pages,
    { citizenId: "viewer", roleIds: new Set(), hasOverridePermission: false },
    currentMemberships,
    { frozen, participationEnabled },
  );

describe("resolve briefing page access", () => {
  test("event managers hold all tiers on managers-only pages", () => {
    const pages = [page({ id: "root", ...managersOnly })] as const;

    const asManager = resolve(pages, memberships({ isEventManager: true }));
    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );

    expect(asManager.get("root")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: true,
    });
    expect(asParticipant.get("root")).toMatchObject({
      canRead: false,
      canEdit: false,
      canAdmin: false,
    });
  });

  test("`event;manage` holds all tiers like the event managers", () => {
    const pages = [page({ id: "root", ...managersOnly })] as const;

    const result = resolveBriefingPageAccess(
      pages,
      { citizenId: "viewer", roleIds: new Set(), hasOverridePermission: true },
      memberships(),
      { frozen: false, participationEnabled: true },
    );

    expect(result.get("root")).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: true,
      canChangeAccess: true,
    });
  });

  test("an event viewers View grant grants reading but not editing", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(EVENT_VIEWERS, AccessLevel.View)],
      }),
    ] as const;

    const result = resolve(pages, memberships());

    expect(result.get("root")).toMatchObject({
      canRead: true,
      canEdit: false,
      canAdmin: false,
    });
  });

  test("a participants View grant requires an RSVP", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(PARTICIPANTS, AccessLevel.View)],
      }),
    ] as const;

    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );
    const asOutsider = resolve(pages, memberships());

    expect(asParticipant.get("root")).toMatchObject({ canRead: true });
    expect(asOutsider.get("root")).toMatchObject({ canRead: false });
  });

  test("a position View grant requires an assignment inside the subtree", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(position("squad"), AccessLevel.View)],
      }),
    ] as const;

    const asMember = resolve(
      pages,
      memberships({ positionScopeIds: new Set(["squad", "wing"]) }),
    );
    const asOther = resolve(
      pages,
      memberships({ positionScopeIds: new Set(["wing"]) }),
    );

    expect(asMember.get("root")).toMatchObject({ canRead: true });
    expect(asOther.get("root")).toMatchObject({ canRead: false });
  });

  test("a position grant of a deleted position degrades to managers only", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(position(null), AccessLevel.View)],
      }),
    ] as const;

    const asParticipant = resolve(
      pages,
      memberships({
        isEventParticipant: true,
        positionScopeIds: new Set(["squad"]),
      }),
    );
    const asManager = resolve(pages, memberships({ isEventManager: true }));

    expect(asParticipant.get("root")).toMatchObject({ canRead: false });
    expect(asManager.get("root")).toMatchObject({ canRead: true });
  });

  test("while the participation is off, participants and position grants grant only the managers", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(PARTICIPANTS, AccessLevel.View)],
      }),
      page({
        id: "squad-page",
        parentId: "root",
        ...managersOnly,
        grants: [grant(position("squad"), AccessLevel.Edit)],
      }),
    ] as const;
    const member = memberships({
      isEventParticipant: true,
      positionScopeIds: new Set(["squad"]),
    });

    const asMember = resolve(pages, member, false, false);
    const asManager = resolve(
      pages,
      memberships({ isEventManager: true }),
      false,
      false,
    );

    for (const pageId of ["root", "squad-page"]) {
      expect(asMember.get(pageId)).toMatchObject({
        canRead: false,
        canEdit: false,
      });
      expect(asManager.get(pageId)).toMatchObject({
        canRead: true,
        canEdit: true,
      });
    }
    expect(resolve(pages, member).get("squad-page")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
  });

  test("a position Edit grant grants subtree members editing and, implied, reading", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(position("squad"), AccessLevel.Edit)],
      }),
    ] as const;

    const asMember = resolve(
      pages,
      memberships({ positionScopeIds: new Set(["squad", "wing"]) }),
    );
    const asSibling = resolve(
      pages,
      memberships({ positionScopeIds: new Set(["wing"]) }),
    );

    expect(asMember.get("root")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
    expect(asSibling.get("root")).toMatchObject({
      canRead: false,
      canEdit: false,
    });
  });

  test("a page grants nothing to someone who cannot read its parent", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(PARTICIPANTS, AccessLevel.View)],
      }),
      page({
        id: "child",
        parentId: "root",
        visibility: WikiPageVisibility.RESTRICTED,
        editability: WikiPageEditability.ALL,
        grants: [grant(EVENT_VIEWERS, AccessLevel.View)],
      }),
    ] as const;

    const asOutsider = resolve(pages, memberships());
    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );

    expect(asOutsider.get("child")).toMatchObject({
      canRead: false,
      canEdit: false,
    });
    expect(asParticipant.get("child")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
  });

  test("INHERIT takes the nearest ancestor's explicit setting", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(PARTICIPANTS, AccessLevel.Edit)],
      }),
      page({ id: "child", parentId: "root" }),
      page({ id: "grandchild", parentId: "child" }),
    ] as const;

    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );
    const asOutsider = resolve(pages, memberships());

    expect(asParticipant.get("grandchild")).toMatchObject({
      canRead: true,
      canEdit: true,
      readScopeSourceId: "root",
      editScopeSourceId: "root",
    });
    expect(asOutsider.get("grandchild")).toMatchObject({
      canRead: false,
      canEdit: false,
    });
  });

  test("INHERIT on a top-level page means managers only", () => {
    const pages = [page({ id: "root" })] as const;

    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );
    const asManager = resolve(pages, memberships({ isEventManager: true }));

    expect(asParticipant.get("root")).toMatchObject({ canRead: false });
    expect(asManager.get("root")).toMatchObject({ canRead: true });
  });

  test("uploading defaults to the managers and EDITORS extends it", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(PARTICIPANTS, AccessLevel.Edit)],
      }),
      page({
        id: "open",
        parentId: "root",
        imageUploadability: WikiPageUploadability.EDITORS,
      }),
      page({ id: "inheriting", parentId: "open" }),
    ] as const;

    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );
    const asManager = resolve(pages, memberships({ isEventManager: true }));

    expect(asParticipant.get("root")).toMatchObject({
      canEdit: true,
      canUploadImages: false,
      canUploadAttachments: false,
    });
    expect(asManager.get("root")).toMatchObject({
      canUploadImages: true,
      canUploadAttachments: true,
    });
    expect(asParticipant.get("open")).toMatchObject({
      canUploadImages: true,
      canUploadAttachments: false,
      imageUploadabilitySourceId: "open",
    });
    expect(asParticipant.get("inheriting")).toMatchObject({
      canUploadImages: true,
      imageUploadabilitySourceId: "open",
    });
  });

  test("editability ALL means everyone who may read the page", () => {
    const pages = [
      page({
        id: "root",
        visibility: WikiPageVisibility.RESTRICTED,
        editability: WikiPageEditability.ALL,
        grants: [grant(PARTICIPANTS, AccessLevel.View)],
      }),
    ] as const;

    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
    );
    const asOutsider = resolve(pages, memberships());

    expect(asParticipant.get("root")).toMatchObject({
      canRead: true,
      canEdit: true,
    });
    expect(asOutsider.get("root")).toMatchObject({
      canRead: false,
      canEdit: false,
    });
  });

  test("the freeze stops editing and uploading also for managers, but keeps reading and the manage views", () => {
    const pages = [
      page({
        id: "root",
        ...managersOnly,
        grants: [grant(PARTICIPANTS, AccessLevel.Edit)],
      }),
    ] as const;

    const asParticipant = resolve(
      pages,
      memberships({ isEventParticipant: true }),
      true,
    );
    const asManager = resolve(
      pages,
      memberships({ isEventManager: true }),
      true,
    );

    expect(asParticipant.get("root")).toMatchObject({
      canRead: true,
      canEdit: false,
      canUploadImages: false,
      canUploadAttachments: false,
    });
    expect(asManager.get("root")).toMatchObject({
      canRead: true,
      canEdit: false,
      canAdmin: true,
      canUploadImages: false,
      canUploadAttachments: false,
    });
  });

  test("a parent cycle denies instead of hanging", () => {
    const pages = [
      page({
        id: "a",
        parentId: "b",
        visibility: WikiPageVisibility.RESTRICTED,
        grants: [grant(EVENT_VIEWERS, AccessLevel.View)],
      }),
      page({ id: "b", parentId: "a" }),
    ] as const;

    const result = resolve(pages, memberships({ isEventParticipant: true }));

    expect(result.get("a")).toMatchObject({ canRead: false });
    expect(result.get("b")).toMatchObject({ canRead: false });
  });

  test("a page whose parent is missing counts as a top-level page and keeps its own visibility", () => {
    const pages = [
      page({
        id: "orphan",
        parentId: "missing",
        visibility: WikiPageVisibility.RESTRICTED,
        grants: [grant(EVENT_VIEWERS, AccessLevel.View)],
      }),
    ] as const;

    const result = resolve(pages, memberships());

    expect(result.get("orphan")).toMatchObject({ canRead: true });
  });
});

const audience = (
  kind: BriefingAudienceKind,
  positionId: string | null = null,
): BriefingAudience => ({ kind, positionId });

/** fleet → wing → squad, plus a sibling wing */
const positions = [
  { id: "fleet", parentPositionId: null },
  { id: "wing", parentPositionId: "fleet" },
  { id: "squad", parentPositionId: "wing" },
  { id: "other-wing", parentPositionId: "fleet" },
] as const;

describe("briefing audiences", () => {
  test("the dialog gets back the audiences that it saved", () => {
    const pairs: (readonly [BriefingAudience, BriefingAudience])[] = [
      [
        audience(BriefingAudienceKind.Inherit),
        audience(BriefingAudienceKind.Inherit),
      ],
      [
        audience(BriefingAudienceKind.Managers),
        audience(BriefingAudienceKind.Managers),
      ],
      [audience(BriefingAudienceKind.All), audience(BriefingAudienceKind.All)],
      [
        audience(BriefingAudienceKind.All),
        audience(BriefingAudienceKind.Participants),
      ],
      [
        audience(BriefingAudienceKind.Participants),
        audience(BriefingAudienceKind.Participants),
      ],
      [
        audience(BriefingAudienceKind.Participants),
        audience(BriefingAudienceKind.Position, "wing"),
      ],
      [
        audience(BriefingAudienceKind.Position, "wing"),
        audience(BriefingAudienceKind.Position, "wing"),
      ],
      [
        audience(BriefingAudienceKind.Position, "wing"),
        audience(BriefingAudienceKind.Managers),
      ],
    ];

    for (const [view, edit] of pairs) {
      const fields = toBriefingPageAccessFields(view, edit);

      expect([
        getBriefingAudience(fields, BriefingTier.View),
        getBriefingAudience(fields, BriefingTier.Edit),
      ]).toEqual([view, edit]);
    }
  });

  test("an editing audience of all is the editability ALL, not a grant", () => {
    expect(
      toBriefingPageAccessFields(
        audience(BriefingAudienceKind.Participants),
        audience(BriefingAudienceKind.All),
      ),
    ).toEqual({
      visibility: WikiPageVisibility.RESTRICTED,
      editability: WikiPageEditability.ALL,
      grants: [grant(PARTICIPANTS, AccessLevel.View)],
    });
  });

  test("the effective audience follows the source of an inherited setting", () => {
    const pagesById = new Map([
      [
        "root",
        toBriefingPageAccessFields(
          audience(BriefingAudienceKind.Participants),
          audience(BriefingAudienceKind.Managers),
        ),
      ],
      [
        "child",
        toBriefingPageAccessFields(
          audience(BriefingAudienceKind.Inherit),
          audience(BriefingAudienceKind.Inherit),
        ),
      ],
    ]);
    const permissions = new Map([
      ["root", { readScopeSourceId: "root", editScopeSourceId: "root" }],
      ["child", { readScopeSourceId: "root", editScopeSourceId: "child" }],
    ]);

    expect(
      getEffectiveBriefingAudience(
        { permissions, pagesById },
        "child",
        BriefingTier.View,
      ),
    ).toEqual(audience(BriefingAudienceKind.Participants));
    expect(
      getEffectiveBriefingAudience(
        { permissions, pagesById },
        "child",
        BriefingTier.Edit,
      ),
    ).toEqual(audience(BriefingAudienceKind.Managers));
  });
});

describe("briefing audience within", () => {
  test("managers are within everything", () => {
    for (const outer of [
      BriefingAudienceKind.Managers,
      BriefingAudienceKind.Participants,
      BriefingAudienceKind.All,
    ]) {
      expect(
        isBriefingAudienceWithin(
          audience(BriefingAudienceKind.Managers),
          audience(outer),
          positions,
        ),
      ).toBe(true);
    }
  });

  test("all contains everything, managers contain only managers", () => {
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Participants),
        audience(BriefingAudienceKind.All),
        positions,
      ),
    ).toBe(true);
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Participants),
        audience(BriefingAudienceKind.Managers),
        positions,
      ),
    ).toBe(false);
  });

  test("participants contain positions but not all", () => {
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Position, "squad"),
        audience(BriefingAudienceKind.Participants),
        positions,
      ),
    ).toBe(true);
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.All),
        audience(BriefingAudienceKind.Participants),
        positions,
      ),
    ).toBe(false);
  });

  test("a position contains its subtree and nothing beside it", () => {
    const outerWing = audience(BriefingAudienceKind.Position, "wing");

    expect(
      [
        audience(BriefingAudienceKind.Position, "squad"),
        audience(BriefingAudienceKind.Position, "wing"),
        audience(BriefingAudienceKind.Position, "other-wing"),
        audience(BriefingAudienceKind.Position, "fleet"),
        audience(BriefingAudienceKind.Participants),
      ].map((inner) => isBriefingAudienceWithin(inner, outerWing, positions)),
    ).toEqual([true, true, false, false, false]);
  });

  test("INHERIT, deleted positions and corrupted lineups fail closed", () => {
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Inherit),
        audience(BriefingAudienceKind.Managers),
        positions,
      ),
    ).toBe(true);
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Participants),
        audience(BriefingAudienceKind.Inherit),
        positions,
      ),
    ).toBe(false);
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Position, null),
        audience(BriefingAudienceKind.Position, "wing"),
        positions,
      ),
    ).toBe(false);
    expect(
      isBriefingAudienceWithin(
        audience(BriefingAudienceKind.Position, "a"),
        audience(BriefingAudienceKind.Position, "ghost"),
        [
          { id: "a", parentPositionId: "b" },
          { id: "b", parentPositionId: "a" },
        ],
      ),
    ).toBe(false);
  });
});
