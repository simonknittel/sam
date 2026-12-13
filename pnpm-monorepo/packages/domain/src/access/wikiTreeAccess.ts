import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import {
  findWikiPageSettingSource,
  resolveWikiPageTier,
} from "../permissions/wikiPageHierarchy.js";
import type { AccessGrant } from "./accessGrant.js";
import type { AccessItemKindConfiguration } from "./accessItemKind.js";
import { AccessLevel, includesAccessLevel } from "./accessLevel.js";
import {
  getGrantedAccessLevel,
  type AccessViewer,
  type EventGroupMemberships,
} from "./resolveAccess.js";

/** The access settings and the grants of a page of the wiki or of a briefing */
export interface WikiPageAccessFields {
  /**
   * INHERIT: the readers of the parent page. RESTRICTED: the grantees of the
   * grants of this page. PUBLIC: everyone, like an "everyone" View grant.
   */
  readonly visibility: WikiPageVisibility;
  /**
   * INHERIT: the editors of the parent page. ALL: everyone who may read this
   * page. RESTRICTED: the grantees of the Edit and Manage grants of this page.
   */
  readonly editability: WikiPageEditability;
  readonly grants: readonly AccessGrant[];
}

/**
 * A page of the global wiki or of a briefing. The wiki and the briefings use
 * the same tree rules; only the kind configuration, the owner and the holders
 * of full access differ (see `createWikiPageAccessResolver()` and
 * `createBriefingPageAccessResolver()`).
 */
export interface WikiTreeAccessPage extends WikiPageAccessFields {
  readonly id: string;
  readonly parentId: string | null;
  /** The own owner. NULL: the owner of the nearest ancestor with an owner. */
  readonly ownerId: string | null;
  readonly imageUploadability: WikiPageUploadability;
  readonly attachmentUploadability: WikiPageUploadability;
}

export interface WikiTreeAccessOptions {
  readonly configuration: AccessItemKindConfiguration;
  readonly viewer: Pick<AccessViewer, "citizenId" | "roleIds">;
  readonly memberships: EventGroupMemberships;
  /**
   * All tiers on every page, before the tree rules: the override permission,
   * and on a briefing also the managers of the event
   */
  readonly hasFullAccess: boolean;
}

export interface WikiTreeAccess<TPage extends WikiTreeAccessPage> {
  readonly canRead: boolean;
  /** Without a freeze of the briefing */
  readonly canEdit: boolean;
  readonly canAdmin: boolean;
  /** The viewer is the effective owner and may read the parent page */
  readonly isEffectiveOwner: boolean;
  readonly visibilitySource: TPage;
  readonly editabilitySource: TPage;
  readonly imageUploadabilitySource: TPage;
  readonly attachmentUploadabilitySource: TPage;
  readonly ownerSource: TPage;
}

enum InheritedSetting {
  Visibility = "visibility",
  Editability = "editability",
  ImageUploadability = "image_uploadability",
  AttachmentUploadability = "attachment_uploadability",
  Owner = "owner",
}

const hasExplicitSetting = (
  page: WikiTreeAccessPage,
  setting: InheritedSetting,
) => {
  switch (setting) {
    case InheritedSetting.Visibility:
      return page.visibility !== WikiPageVisibility.INHERIT;
    case InheritedSetting.Editability:
      return page.editability !== WikiPageEditability.INHERIT;
    case InheritedSetting.ImageUploadability:
      return page.imageUploadability !== WikiPageUploadability.INHERIT;
    case InheritedSetting.AttachmentUploadability:
      return page.attachmentUploadability !== WikiPageUploadability.INHERIT;
    case InheritedSetting.Owner:
      return page.ownerId !== null;
    default:
      throw new Error(`Unknown setting: ${setting satisfies never}`);
  }
};

/** The highest tier as a level */
export const getWikiTreeAccessLevel = ({
  canRead,
  canEdit,
  canAdmin,
}: Pick<
  WikiTreeAccess<WikiTreeAccessPage>,
  "canRead" | "canEdit" | "canAdmin"
>) => {
  if (canAdmin) return AccessLevel.Manage;
  if (canEdit) return AccessLevel.Edit;
  if (canRead) return AccessLevel.View;

  return null;
};

/**
 * The upload settings have no grants: RESTRICTED means the managers of the
 * page only, EDITORS extends that to everyone who may edit. The fallback
 * source of a chain that inherits completely acts like RESTRICTED.
 */
export const isWikiUploadGranted = (
  uploadability: WikiPageUploadability,
  canEdit: boolean,
  canAdmin: boolean,
) => {
  switch (uploadability) {
    case WikiPageUploadability.EDITORS:
      return canEdit;
    case WikiPageUploadability.RESTRICTED:
      return canAdmin;
    case WikiPageUploadability.INHERIT:
      return canAdmin;
    default:
      throw new Error(
        `Unknown uploadability: ${uploadability satisfies never}`,
      );
  }
};

/**
 * The tree rules for one viewer, memoized per page. Pass all pages of the
 * tree including the soft-deleted ones (the trash needs their permissions);
 * deleted ancestors still supply inherited settings.
 *
 * - Full access gives all tiers on every page.
 * - A page gives nothing to someone who cannot read its parent. Thus the
 *   access to a subtree is always a part of the access to the page above it,
 *   and no page can be reached without a readable path from the top.
 * - Manage is additive along the tree: the effective owner and the Manage
 *   grantees of a page manage its whole subtree, also the descendants with
 *   an own owner or own Manage grants. Managing a page includes reading it.
 * - The owner is inherited "nearest setting wins": the effective owner of a
 *   page is the nearest own owner up the chain.
 * - The settings decide which grants count: a grant gives View only while
 *   the visibility of its page is RESTRICTED, Edit only while the
 *   editability of its page is RESTRICTED, and Manage always. A higher level
 *   includes the lower ones.
 * - Edit resolves "nearest setting wins" within these bounds. ALL means
 *   "everyone who may read this page".
 * - The tiers include the lower ones: admin includes edit, edit includes
 *   read.
 * - INHERIT without a reachable parent (top-level page, broken chain, cycle)
 *   is the most restrictive value: only the effective owner and the holders
 *   of Manage and of full access.
 * - A parent cycle denies the page that it reaches again: corrupt data must
 *   neither hang the request nor give access.
 */
export const createWikiTreeAccessResolver = <TPage extends WikiTreeAccessPage>(
  pages: readonly TPage[],
  { configuration, viewer, memberships, hasFullAccess }: WikiTreeAccessOptions,
  /** The lookup of `pages`. It must describe exactly `pages`. */
  pagesById: ReadonlyMap<string, TPage> = new Map(
    pages.map((page) => [page.id, page]),
  ),
) => {
  /** One cache for each setting */
  const sourceCaches: Record<InheritedSetting, Map<string, TPage>> = {
    [InheritedSetting.Visibility]: new Map(),
    [InheritedSetting.Editability]: new Map(),
    [InheritedSetting.ImageUploadability]: new Map(),
    [InheritedSetting.AttachmentUploadability]: new Map(),
    [InheritedSetting.Owner]: new Map(),
  };

  const ownLevelCache = new Map<string, AccessLevel | null>();
  const adminCache = new Map<string, boolean>();
  const editCache = new Map<string, boolean>();
  const readGrantCache = new Map<string, boolean>();
  const readCache = new Map<string, boolean>();
  const adminPending = new Set<string>();
  const editPending = new Set<string>();
  const readGrantPending = new Set<string>();
  const readPending = new Set<string>();

  const findSource = (page: TPage, setting: InheritedSetting) =>
    findWikiPageSettingSource(
      page,
      pagesById,
      sourceCaches[setting],
      (candidate) => hasExplicitSetting(candidate, setting),
    );

  const parentOf = (page: TPage) =>
    page.parentId ? pagesById.get(page.parentId) : undefined;

  const ownLevelOf = (page: TPage) => {
    if (ownLevelCache.has(page.id)) return ownLevelCache.get(page.id) ?? null;

    const level = getGrantedAccessLevel(
      configuration,
      page.grants,
      viewer,
      memberships,
    );
    ownLevelCache.set(page.id, level);
    return level;
  };

  const isEffectivelyOwnedBy = (page: TPage) => {
    const effectiveOwnerId = findSource(page, InheritedSetting.Owner).ownerId;
    return effectiveOwnerId !== null && effectiveOwnerId === viewer.citizenId;
  };

  /**
   * A page whose parent is missing from the data counts as a top-level page,
   * like the inherited settings treat a broken chain
   */
  const isAccessible = (page: TPage) => {
    const parent = parentOf(page);
    return parent ? canReadOf(parent) : true;
  };

  const canAdminOf = (page: TPage): boolean =>
    resolveWikiPageTier(page, adminCache, adminPending, () => {
      if (hasFullAccess) return true;
      if (!isAccessible(page)) return false;
      if (isEffectivelyOwnedBy(page)) return true;
      if (includesAccessLevel(ownLevelOf(page), AccessLevel.Manage))
        return true;

      const parent = parentOf(page);
      return parent ? canAdminOf(parent) : false;
    });

  /**
   * What the own visibility of the page gives, without the "may edit, thus
   * may read" rule and without the gate of the parent. Editability ALL is
   * defined on top of it, thus the two must not use each other.
   */
  const hasReadGrant = (page: TPage): boolean =>
    resolveWikiPageTier(page, readGrantCache, readGrantPending, () => {
      switch (page.visibility) {
        /**
         * Only a top-level page can be PUBLIC. On a child page it means "no
         * own restriction", like INHERIT, thus leftover data cannot widen
         * the read access.
         */
        case WikiPageVisibility.PUBLIC:
          return true;
        case WikiPageVisibility.RESTRICTED:
          return ownLevelOf(page) !== null;
        /** No own restriction; a top-level page has nothing to inherit */
        case WikiPageVisibility.INHERIT:
          return Boolean(parentOf(page));
        default:
          throw new Error(
            `Unknown visibility: ${page.visibility satisfies never}`,
          );
      }
    });

  const canEditOf = (page: TPage): boolean =>
    resolveWikiPageTier(page, editCache, editPending, () => {
      if (hasFullAccess) return true;
      if (canAdminOf(page)) return true;
      if (!isAccessible(page)) return false;

      switch (page.editability) {
        case WikiPageEditability.ALL:
          return hasReadGrant(page);
        case WikiPageEditability.RESTRICTED:
          return includesAccessLevel(ownLevelOf(page), AccessLevel.Edit);
        case WikiPageEditability.INHERIT: {
          const parent = parentOf(page);
          return parent ? canEditOf(parent) : false;
        }
        default:
          throw new Error(
            `Unknown editability: ${page.editability satisfies never}`,
          );
      }
    });

  const canReadOf = (page: TPage): boolean =>
    resolveWikiPageTier(page, readCache, readPending, () => {
      if (hasFullAccess) return true;
      if (canEditOf(page)) return true;
      return isAccessible(page) && hasReadGrant(page);
    });

  const get = (pageId: string): WikiTreeAccess<TPage> | undefined => {
    const page = pagesById.get(pageId);
    if (!page) return undefined;

    const canAdmin = canAdminOf(page);

    return {
      canRead: canReadOf(page),
      canEdit: canEditOf(page),
      canAdmin,
      isEffectiveOwner: canAdmin && isEffectivelyOwnedBy(page),
      visibilitySource: findSource(page, InheritedSetting.Visibility),
      editabilitySource: findSource(page, InheritedSetting.Editability),
      imageUploadabilitySource: findSource(
        page,
        InheritedSetting.ImageUploadability,
      ),
      attachmentUploadabilitySource: findSource(
        page,
        InheritedSetting.AttachmentUploadability,
      ),
      ownerSource: findSource(page, InheritedSetting.Owner),
    };
  };

  return { get };
};
