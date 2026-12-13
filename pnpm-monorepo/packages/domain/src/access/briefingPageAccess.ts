import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { mergeAccessGrants, type AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind, type AccessGrantee } from "./accessGrantee.js";
import { BRIEFING_PAGE_ACCESS } from "./accessItemKind.js";
import { AccessLevel, includesAccessLevel } from "./accessLevel.js";
import type { AccessViewer, EventGroupMemberships } from "./resolveAccess.js";
import {
  createWikiTreeAccessResolver,
  isWikiUploadGranted,
  type WikiPageAccessFields,
} from "./wikiTreeAccess.js";

/**
 * A page of a briefing. The visibility and the editability decide whether a
 * tier inherits from the parent page; the grants name the event groups. The
 * pages have no own owner: the managers of the event manage all pages.
 */
export interface BriefingPageAccessSource extends WikiPageAccessFields {
  readonly id: string;
  readonly parentId: string | null;
  readonly imageUploadability: WikiPageUploadability;
  readonly attachmentUploadability: WikiPageUploadability;
}

/** The override permission is `event;manage` */
export type BriefingPageAccessViewer = Pick<
  AccessViewer,
  "citizenId" | "roleIds" | "hasOverridePermission"
>;

export interface BriefingPageAccessOptions {
  /** The event is over: nobody edits or uploads any more */
  readonly frozen: boolean;
  /** See `isBriefingAudienceAvailable()` */
  readonly participationEnabled: boolean;
}

export interface ResolvedBriefingPageAccess {
  readonly canRead: boolean;
  /** Includes the freeze after the event */
  readonly canEdit: boolean;
  /**
   * Stays true for the managers of the event after the freeze, thus the
   * views of the managers that only read (snapshot history, trash) keep
   * working. Each change also checks the freeze itself.
   */
  readonly canAdmin: boolean;
  readonly canUploadImages: boolean;
  readonly canUploadAttachments: boolean;
  /** The managers of the event. The pages have no owner to transfer. */
  readonly canChangeAccess: boolean;
  /**
   * The page whose own (not INHERIT) setting supplies the effective audience.
   * The own id if the page does not inherit. A chain that inherits
   * completely gives its last reachable page, whose INHERIT means "managers
   * only".
   */
  readonly readScopeSourceId: string;
  readonly editScopeSourceId: string;
  readonly imageUploadabilitySourceId: string;
  readonly attachmentUploadabilitySourceId: string;
}

/**
 * The participants and the citizens of a position come from the
 * participation. While the participation of the event is turned off, these
 * groups name nobody: their grants give only the managers access (fail
 * closed, like a deleted position), and the dialog does not offer them.
 */
const applyParticipationSetting = (
  memberships: EventGroupMemberships,
  participationEnabled: boolean,
): EventGroupMemberships =>
  participationEnabled
    ? memberships
    : {
        ...memberships,
        isEventParticipant: false,
        positionScopeIds: new Set(),
      };

/**
 * The access of one viewer to the pages of one briefing, memoized per page.
 * Pass all pages of the briefing including the soft-deleted ones (the trash
 * needs their permissions). The tree rules: see
 * `createWikiTreeAccessResolver()`.
 *
 * - The managers of the event (with the `event;manage` holders) have all
 *   tiers on every page. The pages have no own owner and no Manage grants.
 * - The event viewers are everyone who reaches the event: the application
 *   builds a briefing context only for the viewers of the event.
 * - The edit grant without the freeze decides the "may edit, thus may read"
 *   rule, thus a viewer who reads through an edit grant keeps reading after
 *   the event.
 * - INHERIT without a reachable parent means managers only. The root page
 *   always has own settings; this is the safety net.
 * - After the event (`frozen`) nobody edits or uploads; reading and the
 *   `canAdmin` of the managers stay.
 */
export const createBriefingPageAccessResolver = (
  pages: readonly BriefingPageAccessSource[],
  viewer: BriefingPageAccessViewer,
  memberships: EventGroupMemberships,
  { frozen, participationEnabled }: BriefingPageAccessOptions,
) => {
  const treeResolver = createWikiTreeAccessResolver(
    pages.map((page) => ({ ...page, ownerId: null })),
    {
      configuration: BRIEFING_PAGE_ACCESS,
      viewer,
      memberships: applyParticipationSetting(memberships, participationEnabled),
      hasFullAccess: viewer.hasOverridePermission || memberships.isEventManager,
    },
  );

  const get = (pageId: string): ResolvedBriefingPageAccess | undefined => {
    const access = treeResolver.get(pageId);
    if (!access) return undefined;

    const canEdit = access.canEdit && !frozen;
    const isUploadGranted = (uploadability: WikiPageUploadability) =>
      !frozen && isWikiUploadGranted(uploadability, canEdit, access.canAdmin);

    return {
      canRead: access.canRead,
      canEdit,
      canAdmin: access.canAdmin,
      canUploadImages: isUploadGranted(
        access.imageUploadabilitySource.imageUploadability,
      ),
      canUploadAttachments: isUploadGranted(
        access.attachmentUploadabilitySource.attachmentUploadability,
      ),
      canChangeAccess: access.canAdmin,
      readScopeSourceId: access.visibilitySource.id,
      editScopeSourceId: access.editabilitySource.id,
      imageUploadabilitySourceId: access.imageUploadabilitySource.id,
      attachmentUploadabilitySourceId: access.attachmentUploadabilitySource.id,
    };
  };

  return { get };
};

export const resolveBriefingPageAccess = (
  pages: readonly BriefingPageAccessSource[],
  viewer: BriefingPageAccessViewer,
  memberships: EventGroupMemberships,
  options: BriefingPageAccessOptions,
) => {
  const resolver = createBriefingPageAccessResolver(
    pages,
    viewer,
    memberships,
    options,
  );

  const result = new Map<string, ResolvedBriefingPageAccess>();
  for (const page of pages) {
    const access = resolver.get(page.id);
    if (access) result.set(page.id, access);
  }

  return result;
};

export enum BriefingTier {
  View = "view",
  Edit = "edit",
}

/** The audiences that the briefing dialog offers for each tier */
export enum BriefingAudienceKind {
  /** The audience of the parent page */
  Inherit = "inherit",
  /** Only the managers of the event */
  Managers = "managers",
  Participants = "participants",
  /** The citizens of a lineup position and of its sub-positions */
  Position = "position",
  /**
   * Viewing: everyone who may see the event. Editing: everyone who may view
   * the page.
   */
  All = "all",
}

export interface BriefingAudience {
  readonly kind: BriefingAudienceKind;
  /** Only for `BriefingAudienceKind.Position`. Null: a deleted position. */
  readonly positionId: string | null;
}

export const MANAGERS_AUDIENCE: BriefingAudience = {
  kind: BriefingAudienceKind.Managers,
  positionId: null,
};

/**
 * Only the managers read the page: INHERIT on a briefing page has no parent
 * audience to read from, thus it counts as managers only
 */
export const isManagersOnlyAudience = ({ kind }: BriefingAudience) =>
  kind === BriefingAudienceKind.Managers ||
  kind === BriefingAudienceKind.Inherit;

/**
 * PARTICIPANTS and POSITION get their audience from the participation, thus
 * they are not available while the participation of the event is turned off
 * (see `createBriefingPageAccessResolver()`)
 */
export const isBriefingAudienceAvailable = (
  kind: BriefingAudienceKind,
  participationEnabled: boolean,
) =>
  participationEnabled ||
  (kind !== BriefingAudienceKind.Participants &&
    kind !== BriefingAudienceKind.Position);

const toGranteeOfAudience = (
  audience: BriefingAudience,
  tier: BriefingTier,
): AccessGrantee | null => {
  switch (audience.kind) {
    case BriefingAudienceKind.Inherit:
    case BriefingAudienceKind.Managers:
      return null;

    case BriefingAudienceKind.Participants:
      return { kind: AccessGranteeKind.EventParticipants };

    case BriefingAudienceKind.Position:
      return {
        kind: AccessGranteeKind.Position,
        positionId: audience.positionId,
      };

    /** Editing: the editability ALL, not a grant */
    case BriefingAudienceKind.All:
      return tier === BriefingTier.View
        ? { kind: AccessGranteeKind.EventViewers }
        : null;

    default:
      throw new Error(
        `Unknown briefing audience: ${audience.kind satisfies never}`,
      );
  }
};

const getEditabilityOfAudience = (kind: BriefingAudienceKind) => {
  switch (kind) {
    case BriefingAudienceKind.Inherit:
      return WikiPageEditability.INHERIT;
    case BriefingAudienceKind.All:
      return WikiPageEditability.ALL;
    case BriefingAudienceKind.Managers:
    case BriefingAudienceKind.Participants:
    case BriefingAudienceKind.Position:
      return WikiPageEditability.RESTRICTED;
    default:
      throw new Error(`Unknown briefing audience: ${kind satisfies never}`);
  }
};

/**
 * The settings and the grants of a page for the audiences of its two tiers.
 * A viewing audience "all" becomes an event viewers grant; an editing
 * audience "all" becomes the editability ALL ("everyone who may view the
 * page"), because an event viewers grant would also give viewing.
 */
export const toBriefingPageAccessFields = (
  view: BriefingAudience,
  edit: BriefingAudience,
): WikiPageAccessFields => {
  const viewGrantee = toGranteeOfAudience(view, BriefingTier.View);
  const editGrantee = toGranteeOfAudience(edit, BriefingTier.Edit);

  return {
    visibility:
      view.kind === BriefingAudienceKind.Inherit
        ? WikiPageVisibility.INHERIT
        : WikiPageVisibility.RESTRICTED,
    editability: getEditabilityOfAudience(edit.kind),
    grants: mergeAccessGrants([
      ...(viewGrantee
        ? [{ grantee: viewGrantee, level: AccessLevel.View }]
        : []),
      ...(editGrantee
        ? [{ grantee: editGrantee, level: AccessLevel.Edit }]
        : []),
    ]),
  };
};

/** From narrow to wide */
const getAudienceRank = (kind: BriefingAudienceKind) => {
  switch (kind) {
    case BriefingAudienceKind.Inherit:
    case BriefingAudienceKind.Managers:
      return 0;
    case BriefingAudienceKind.Position:
      return 1;
    case BriefingAudienceKind.Participants:
      return 2;
    case BriefingAudienceKind.All:
      return 3;
    default:
      throw new Error(`Unknown briefing audience: ${kind satisfies never}`);
  }
};

const toAudienceOfGrantee = (grantee: AccessGrantee): BriefingAudience => {
  switch (grantee.kind) {
    case AccessGranteeKind.EventViewers:
      return { kind: BriefingAudienceKind.All, positionId: null };

    case AccessGranteeKind.EventParticipants:
      return { kind: BriefingAudienceKind.Participants, positionId: null };

    case AccessGranteeKind.Position:
      return {
        kind: BriefingAudienceKind.Position,
        positionId: grantee.positionId,
      };

    /** Not grantees of a briefing page: they give nothing */
    case AccessGranteeKind.EventManagers:
    case AccessGranteeKind.Citizen:
    case AccessGranteeKind.Role:
    case AccessGranteeKind.Everyone:
      return MANAGERS_AUDIENCE;

    default:
      throw new Error(
        `Unknown grantee: ${JSON.stringify(grantee satisfies never)}`,
      );
  }
};

/** The widest audience of the grants, or the managers without a grant */
const getWidestAudience = (grants: readonly AccessGrant[]) =>
  grants
    .map(({ grantee }) => toAudienceOfGrantee(grantee))
    .reduce(
      (widest, audience) =>
        getAudienceRank(audience.kind) > getAudienceRank(widest.kind)
          ? audience
          : widest,
      MANAGERS_AUDIENCE,
    );

/**
 * The audience of one tier of a page, as the dialog shows it: the inverse of
 * `toBriefingPageAccessFields()`. Each grant gives viewing, thus the viewing
 * audience is the widest grantee of all grants.
 */
export const getBriefingAudience = (
  page: WikiPageAccessFields,
  tier: BriefingTier,
): BriefingAudience => {
  switch (tier) {
    case BriefingTier.View:
      switch (page.visibility) {
        case WikiPageVisibility.INHERIT:
          return { kind: BriefingAudienceKind.Inherit, positionId: null };
        case WikiPageVisibility.PUBLIC:
          return { kind: BriefingAudienceKind.All, positionId: null };
        case WikiPageVisibility.RESTRICTED:
          return getWidestAudience(page.grants);
        default:
          throw new Error(
            `Unknown visibility: ${page.visibility satisfies never}`,
          );
      }

    case BriefingTier.Edit:
      switch (page.editability) {
        case WikiPageEditability.INHERIT:
          return { kind: BriefingAudienceKind.Inherit, positionId: null };
        case WikiPageEditability.ALL:
          return { kind: BriefingAudienceKind.All, positionId: null };
        case WikiPageEditability.RESTRICTED:
          return getWidestAudience(
            page.grants.filter(({ level }) =>
              includesAccessLevel(level, AccessLevel.Edit),
            ),
          );
        default:
          throw new Error(
            `Unknown editability: ${page.editability satisfies never}`,
          );
      }

    default:
      throw new Error(`Unknown briefing tier: ${tier satisfies never}`);
  }
};

interface BriefingAudienceContext {
  readonly permissions: ReadonlyMap<
    string,
    Pick<ResolvedBriefingPageAccess, "readScopeSourceId" | "editScopeSourceId">
  >;
  readonly pagesById: ReadonlyMap<string, WikiPageAccessFields>;
}

/**
 * The audience of a tier of a page after the INHERIT resolution, from the
 * source ids of the resolver. The fallback source of a chain that inherits
 * completely keeps INHERIT, which means managers only, like the resolver.
 * For the validation and the display of a selection in the dialog.
 */
export const getEffectiveBriefingAudience = (
  context: BriefingAudienceContext,
  pageId: string,
  tier: BriefingTier,
): BriefingAudience => {
  const permissions = context.permissions.get(pageId);
  const sourceId =
    tier === BriefingTier.View
      ? permissions?.readScopeSourceId
      : permissions?.editScopeSourceId;
  const source = sourceId ? context.pagesById.get(sourceId) : undefined;
  if (!source) return MANAGERS_AUDIENCE;

  const audience = getBriefingAudience(source, tier);
  return audience.kind === BriefingAudienceKind.Inherit
    ? MANAGERS_AUDIENCE
    : audience;
};

interface FlatPosition {
  readonly id: string;
  readonly parentPositionId: string | null;
}

/**
 * Whether the audience `inner` is inside the audience `outer`: the rule that
 * keeps the editing audience of a page inside its viewing audience. The
 * audiences order as managers, position, participants, all (the assigned
 * citizens are participants: a cancelled participation removes the
 * assignments). One position is inside another exactly when it is in the
 * subtree of the other. The callers resolve INHERIT to the effective
 * audience first; a remaining INHERIT counts as managers (fail closed), and
 * a deleted position contains only the managers. An editing audience "all"
 * is only inside a viewing audience "all".
 */
export const isBriefingAudienceWithin = (
  inner: BriefingAudience,
  outer: BriefingAudience,
  positions: readonly FlatPosition[],
): boolean => {
  const innerKind =
    inner.kind === BriefingAudienceKind.Inherit
      ? BriefingAudienceKind.Managers
      : inner.kind;
  const outerKind =
    outer.kind === BriefingAudienceKind.Inherit
      ? BriefingAudienceKind.Managers
      : outer.kind;

  if (innerKind === BriefingAudienceKind.Managers) return true;
  if (outerKind === BriefingAudienceKind.All) return true;
  if (outerKind === BriefingAudienceKind.Managers) return false;

  if (outerKind === BriefingAudienceKind.Participants)
    return (
      innerKind === BriefingAudienceKind.Participants ||
      innerKind === BriefingAudienceKind.Position
    );

  /** The outer audience is a position: the inner one is in its subtree */
  if (innerKind !== BriefingAudienceKind.Position) return false;
  if (!inner.positionId || !outer.positionId) return false;

  const parentIdsById = new Map(
    positions.map((position) => [position.id, position.parentPositionId]),
  );
  const visited = new Set<string>();
  let currentId: string | null = inner.positionId;
  while (currentId && !visited.has(currentId)) {
    if (currentId === outer.positionId) return true;
    visited.add(currentId);
    currentId = parentIdsById.get(currentId) ?? null;
  }

  return false;
};
