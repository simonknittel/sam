import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import { AccessItemKind } from "@sam-monorepo/domain";
import { toAccessOwnerGrantData } from "../access/accessOwner.js";
import type { WikiSharedContextPage } from "./wikiContext.js";

/** The settings and the own owner of a new page */
export interface NewWikiPagePermissions {
  readonly visibility: WikiPageVisibility;
  readonly editability: WikiPageEditability;
  readonly imageUploadability: WikiPageUploadability;
  readonly attachmentUploadability: WikiPageUploadability;
  /** Null: the page inherits the owner of its parent page */
  readonly ownerId: string | null;
}

/**
 * The tiers of a page below a parent: the page takes all tiers of its
 * parent. A new page below a parent also has no own owner (`ownerId: null`),
 * a moved page keeps its owner.
 */
export const INHERITED_WIKI_PAGE_PERMISSIONS = {
  visibility: WikiPageVisibility.INHERIT,
  editability: WikiPageEditability.INHERIT,
  imageUploadability: WikiPageUploadability.INHERIT,
  attachmentUploadability: WikiPageUploadability.INHERIT,
} as const satisfies Omit<NewWikiPagePermissions, "ownerId">;

/**
 * The tiers of a page at the top of the global wiki: there is nothing to
 * inherit from, thus only the owner (and `wiki;manage`) can see the page at
 * first
 */
export const TOP_LEVEL_WIKI_PAGE_PERMISSIONS = {
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
  imageUploadability: WikiPageUploadability.RESTRICTED,
  attachmentUploadability: WikiPageUploadability.RESTRICTED,
} as const satisfies Omit<NewWikiPagePermissions, "ownerId">;

export const getTopLevelWikiPagePermissions = (
  ownerId: string | null,
): NewWikiPagePermissions => ({ ...TOP_LEVEL_WIKI_PAGE_PERMISSIONS, ownerId });

/** The create data of a new page: the settings and the owner grant */
export const toWikiPagePermissionsCreateData = (
  { ownerId, ...settings }: NewWikiPagePermissions,
  createdById: string | null,
) => ({
  ...settings,
  ...(ownerId === null
    ? {}
    : {
        accessGrants: {
          create: toAccessOwnerGrantData(
            AccessItemKind.WikiPage,
            ownerId,
            createdById,
          ),
        },
      }),
});

export const getNextWikiPageSortOrder = (
  pages: readonly Pick<WikiSharedContextPage, "parentId" | "sortOrder">[],
  parentId: string | null,
) => {
  const siblings = pages.filter((page) => page.parentId === parentId);

  return siblings.length > 0
    ? Math.max(...siblings.map((page) => page.sortOrder)) + 1
    : 0;
};
