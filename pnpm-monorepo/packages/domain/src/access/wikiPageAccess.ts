import { WIKI_PAGE_ACCESS } from "./accessItemKind.js";
import {
  NO_EVENT_GROUP_MEMBERSHIPS,
  toAccessCapabilities,
  type AccessViewer,
} from "./resolveAccess.js";
import {
  createWikiTreeAccessResolver,
  getWikiTreeAccessLevel,
  isWikiUploadGranted,
  type WikiTreeAccessPage,
} from "./wikiTreeAccess.js";

/** A page of the global wiki with its owner, its settings and its grants */
export type WikiPageAccessSource = WikiTreeAccessPage;

/** The override permission is `wiki;manage` */
export type WikiPageAccessViewer = Pick<
  AccessViewer,
  "citizenId" | "roleIds" | "hasOverridePermission"
>;

export interface ResolvedWikiPageAccess {
  readonly canRead: boolean;
  readonly canEdit: boolean;
  /** Manage: settings, access, delete */
  readonly canAdmin: boolean;
  readonly canUploadImages: boolean;
  readonly canUploadAttachments: boolean;
  /** Replace the settings and the grants of the page */
  readonly canChangeAccess: boolean;
  /**
   * The effective owner and the `wiki;manage` holders. The other managers of
   * the page cannot transfer the owner.
   */
  readonly canTransferOwner: boolean;
  /**
   * The page whose own (not INHERIT, not NULL) setting supplies the effective
   * value. The own id if the page does not inherit. The permission dialog
   * shows where an inherited setting comes from. Manage has no source: it is
   * additive along the whole chain.
   */
  readonly visibilitySourceId: string;
  readonly editabilitySourceId: string;
  readonly imageUploadabilitySourceId: string;
  readonly attachmentUploadabilitySourceId: string;
  readonly ownerSourceId: string;
  /** The owner after the inheritance. NULL if no page of the chain has one. */
  readonly effectiveOwnerId: string | null;
}

/**
 * The access of one viewer to the pages of the global wiki, memoized per
 * page. The tree rules: see `createWikiTreeAccessResolver()`. `wiki;manage`
 * gives all tiers on every page. The creator has no rights: top-level pages
 * start with the creator as own owner, child pages start inheriting, and the
 * owner is transferable, thus access can be revoked when members leave or
 * switch departments.
 */
export const createWikiPageAccessResolver = (
  pages: readonly WikiPageAccessSource[],
  viewer: WikiPageAccessViewer,
  /**
   * The lookup of `pages`, for `createWikiPageAccessRoleResolvers()`, which
   * shares one across all roles. It must describe exactly `pages`.
   */
  pagesById?: ReadonlyMap<string, WikiPageAccessSource>,
) => {
  const treeResolver = createWikiTreeAccessResolver(
    pages,
    {
      configuration: WIKI_PAGE_ACCESS,
      viewer,
      memberships: NO_EVENT_GROUP_MEMBERSHIPS,
      hasFullAccess: viewer.hasOverridePermission,
    },
    pagesById,
  );

  const get = (pageId: string): ResolvedWikiPageAccess | undefined => {
    const access = treeResolver.get(pageId);
    if (!access) return undefined;

    const { canRead, canEdit, canAdmin } = access;
    const capabilities = toAccessCapabilities({
      configuration: WIKI_PAGE_ACCESS,
      viewer: { ...viewer, hasSharePermission: false },
      isOwner: access.isEffectiveOwner,
      grantedLevel: getWikiTreeAccessLevel(access),
    });

    return {
      canRead,
      canEdit,
      canAdmin,
      canUploadImages: isWikiUploadGranted(
        access.imageUploadabilitySource.imageUploadability,
        canEdit,
        canAdmin,
      ),
      canUploadAttachments: isWikiUploadGranted(
        access.attachmentUploadabilitySource.attachmentUploadability,
        canEdit,
        canAdmin,
      ),
      canChangeAccess: capabilities.canChangeAccess,
      canTransferOwner: capabilities.canTransferOwner,
      visibilitySourceId: access.visibilitySource.id,
      editabilitySourceId: access.editabilitySource.id,
      imageUploadabilitySourceId: access.imageUploadabilitySource.id,
      attachmentUploadabilitySourceId: access.attachmentUploadabilitySource.id,
      ownerSourceId: access.ownerSource.id,
      effectiveOwnerId: access.ownerSource.ownerId,
    };
  };

  return { get };
};

export const resolveWikiPageAccess = (
  pages: readonly WikiPageAccessSource[],
  viewer: WikiPageAccessViewer,
) => {
  const resolver = createWikiPageAccessResolver(pages, viewer);

  const result = new Map<string, ResolvedWikiPageAccess>();
  for (const page of pages) {
    const access = resolver.get(page.id);
    if (access) result.set(page.id, access);
  }

  return result;
};

export interface WikiPageAccessRole {
  readonly id: string;
  /**
   * The roles that a citizen with this role effectively has: the role and
   * the roles that it inherits, like `resolveEffectiveRoles()` without the
   * level gate, which depends on each assignment
   */
  readonly effectiveRoleIds: readonly string[];
  /** The role has `wiki;manage` */
  readonly hasOverridePermission: boolean;
}

/**
 * The wiki access of a citizen whose only role is the given role. Answers
 * "which roles may read, edit or manage this page?" without the citizens of
 * the roles, with the same resolver as the requests. The citizen grants and
 * the owner do not apply: the resolvers run without a citizen.
 *
 * One resolver for each role covers all pages. The results describe the
 * given pages: build the resolvers again after a change of the pages.
 */
export const createWikiPageAccessRoleResolvers = (
  pages: readonly WikiPageAccessSource[],
  roles: readonly WikiPageAccessRole[],
) => {
  /**
   * The lookup is the same for each role, and its creation costs more than
   * one question about a page for all roles of the organization
   */
  const pagesById = new Map(pages.map((page) => [page.id, page]));

  return roles.map((role) => ({
    role,
    resolver: createWikiPageAccessResolver(
      pages,
      {
        citizenId: null,
        roleIds: new Set(role.effectiveRoleIds),
        hasOverridePermission: role.hasOverridePermission,
      },
      pagesById,
    ),
  }));
};

export const findWikiPageReaderRoleIds = (
  pages: readonly WikiPageAccessSource[],
  roles: readonly WikiPageAccessRole[],
  pageId: string,
) =>
  new Set(
    createWikiPageAccessRoleResolvers(pages, roles)
      .filter(({ resolver }) => resolver.get(pageId)?.canRead)
      .map(({ role }) => role.id),
  );
