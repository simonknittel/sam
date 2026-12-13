import {
  WikiPageNamespace,
  type WikiPage,
} from "@sam-monorepo/database/client";
import {
  GLOBAL_WIKI_HREF_BASE,
  resolveWikiPageAccess,
  WIKI_PAGE_ACCESS,
  WikiScopeKind,
  type AccessGrant,
  type ResolvedWikiPageAccess,
  type WikiPageAccessViewer,
} from "@sam-monorepo/domain";
import type { WikiPageHrefBase } from "@sam-monorepo/wiki-editor/helpers";
import {
  ACCESS_GRANT_SELECT,
  getAccessOwnerId,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import { toAccessViewer } from "../access/accessViewer.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";

/**
 * Page fields both context flavors load — everything the shared
 * tree/breadcrumb/target/index utilities read. The access settings and the
 * grants stay out: each context loads its own (see `WikiContextPage` and
 * `EventWikiContextPage`).
 */
export type WikiSharedContextPage = Pick<
  WikiPage,
  | "id"
  | "parentId"
  | "title"
  | "slug"
  | "iconId"
  | "sortOrder"
  | "sidebarMode"
  | "imageUploadability"
  | "attachmentUploadability"
  | "createdAt"
  | "updatedAt"
  | "deletedAt"
  | "deletedById"
  | "eventId"
  | "templateId"
>;

export type WikiContextPage = WikiSharedContextPage &
  Pick<WikiPage, "visibility" | "editability"> & {
    /** The citizen of the owner grant. Null: the owner of the parent page. */
    readonly ownerId: string | null;
    /** Without the owner grant */
    readonly grants: AccessGrant[];
  };

/** The tiers that the tree, breadcrumb, target and index helpers read */
export type WikiPageTierPermissions = Pick<
  ResolvedWikiPageAccess,
  "canRead" | "canEdit" | "canAdmin"
>;

/**
 * Structural subset shared by the global and the event wiki context, so the
 * tree/breadcrumb/target/index utilities serve both namespaces.
 */
export interface WikiSharedContext {
  /** Pages that are not soft-deleted */
  pages: WikiSharedContextPage[];
  pagesById: Map<string, WikiSharedContextPage>;
  permissions: Map<string, WikiPageTierPermissions>;
}

export interface WikiContext {
  readonly kind: WikiScopeKind.Wiki;
  readonly hrefBase: WikiPageHrefBase;
  viewer: WikiPageAccessViewer;
  /** All pages of the WIKI namespace, including soft-deleted ones */
  allPages: WikiContextPage[];
  /** Pages that are not soft-deleted */
  pages: WikiContextPage[];
  pagesById: Map<string, WikiContextPage>;
  permissions: Map<string, ResolvedWikiPageAccess>;
}

export const WIKI_CONTEXT_PAGE_SELECT = {
  id: true,
  parentId: true,
  title: true,
  slug: true,
  iconId: true,
  sortOrder: true,
  sidebarMode: true,
  visibility: true,
  editability: true,
  imageUploadability: true,
  attachmentUploadability: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  deletedById: true,
  eventId: true,
  templateId: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const;

/**
 * All pages of the global wiki with their grants, for the resolvers of the
 * wiki. Until the contract migration, a page can be PUBLIC without an
 * "everyone" grant: the resolver reads PUBLIC like such a grant.
 */
export const findWikiContextPages = async (
  context: Pick<ApplicationContext, "prisma">,
): Promise<WikiContextPage[]> => {
  const pages = await context.prisma.wikiPage.findMany({
    where: { namespace: WikiPageNamespace.WIKI },
    select: WIKI_CONTEXT_PAGE_SELECT,
  });

  return pages.map(({ accessGrants, ...page }) => ({
    ...page,
    ownerId: getAccessOwnerId(accessGrants),
    grants: toAccessGrants(accessGrants),
  }));
};

/** The override permission of the wiki is `wiki;manage` */
export const toWikiPageAccessViewer = (actor: Actor): WikiPageAccessViewer =>
  toAccessViewer(actor, WIKI_PAGE_ACCESS);

export const buildWikiContext = (
  context: ApplicationContext,
  actor: Actor,
): Promise<WikiContext> =>
  withSpan(context, "buildWikiContext", async () => {
    const allPages = await findWikiContextPages(context);
    const viewer = toWikiPageAccessViewer(actor);
    const permissions = resolveWikiPageAccess(allPages, viewer);
    const pages = allPages.filter((page) => page.deletedAt === null);

    return {
      kind: WikiScopeKind.Wiki,
      hrefBase: GLOBAL_WIKI_HREF_BASE,
      viewer,
      allPages,
      pages,
      pagesById: new Map(allPages.map((page) => [page.id, page])),
      permissions,
    };
  });
