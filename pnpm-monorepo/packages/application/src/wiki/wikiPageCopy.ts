import { WikiPageNamespace, type Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  eventContainerColumns,
  mergeAccessGrants,
  type AccessGrant,
  type EventContainer,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { WikiSharedContextPage } from "./wikiContext.js";
import {
  toWikiPagePermissionsCreateData,
  type NewWikiPagePermissions,
} from "./wikiPageDefaults.js";
import { findOrCreateWikiTags, toWikiPageTagsText } from "./wikiTags.js";

export interface CopiedWikiPage {
  readonly id: string;
  readonly sourcePageId: string;
  readonly title: string;
  readonly parentId: string | null;
}

/** One page to create, in depth-first order (parents before their children) */
export interface WikiPageCopyEntry {
  readonly source: Pick<
    WikiSharedContextPage,
    | "id"
    | "sidebarMode"
    | "iconId"
    | "imageUploadability"
    | "attachmentUploadability"
  >;
  readonly title: string;
  readonly slug: string;
  /**
   * Source id of the page whose copy becomes the parent. NULL places the
   * copy directly under `rootParentId`.
   */
  readonly parentSourceId: string | null;
  readonly sortOrder: number;
  readonly permissions: NewWikiPagePermissions;
}

interface CopyWikiPagesParams {
  readonly entries: readonly WikiPageCopyEntry[];
  /** NULL copies into the global wiki */
  readonly targetContainer: EventContainer | null;
  readonly rootParentId: string | null;
  /**
   * Source id → already existing target id, for entries whose parent is not
   * itself part of this copy (the replace-paste's destination page).
   */
  readonly initialIdBySourceId?: ReadonlyMap<string, string>;
  readonly createdByEntityId: string;
  /**
   * Carries the access settings, the grants and the upload tiers of the
   * source pages over instead of resetting them to INHERIT, and remaps the
   * position grants through this map. Used by the briefing copy
   * (`copyBriefingTree`), where the audiences are the point of the
   * blueprint; a position that is not in the map becomes a grant of a
   * deleted position, which gives only the managers access.
   */
  readonly carryBriefingScopes?: {
    readonly positionIdBySourceId: ReadonlyMap<string, string>;
  };
}

interface CopyWikiPagesResult {
  readonly copiedPages: CopiedWikiPage[];
  readonly newIdBySourceId: Map<string, string>;
  readonly slugBySourceId: Map<string, string>;
}

/**
 * Remaps the position grants of one page onto the copied lineup. An
 * unmapped position becomes NULL: the same fail-closed state that a deleted
 * position causes (see `AccessGrant.granteePosition`). Two grants that end
 * on the same position merge to the higher level.
 */
export const remapBriefingPositionGrants = (
  grants: readonly AccessGrant[],
  positionIdBySourceId: ReadonlyMap<string, string>,
): AccessGrant[] =>
  mergeAccessGrants(
    grants.map((grant) =>
      grant.grantee.kind === AccessGranteeKind.Position
        ? {
            ...grant,
            grantee: {
              kind: AccessGranteeKind.Position,
              positionId: grant.grantee.positionId
                ? (positionIdBySourceId.get(grant.grantee.positionId) ?? null)
                : null,
            },
          }
        : grant,
    ),
  );

/**
 * Creates the given pages inside the target container, on the caller's
 * transaction. The shared core of every wiki copy: the subtree copy of the
 * app and the briefing copy (`copyBriefingTree`).
 *
 * Content (including the Yjs document) is copied from the last persisted
 * state — unsaved changes of a live collab session are not included. Images
 * and attachments keep referencing the source pages' uploads; each copy
 * gets the upload links of its source page (WikiPage.uploads), which agree
 * with the copied content, so attachment downloads are permission-checked
 * against the copy itself and the upload cleanup keeps them. Tags carry over
 * by name: found or created in the target scope (see findOrCreateWikiTags),
 * which links the identical tag on a same-scope copy and recreates it on a
 * cross-scope one.
 */
export const copyWikiPagesIntoContainer = async (
  transaction: Prisma.TransactionClient,
  params: CopyWikiPagesParams,
): Promise<CopyWikiPagesResult> => {
  const sourcePageIds = params.entries.map((entry) => entry.source.id);

  const [contentRows, tagAssignments] = await Promise.all([
    transaction.wikiPage.findMany({
      where: { id: { in: sourcePageIds } },
      select: {
        id: true,
        content: true,
        searchText: true,
        ydoc: true,
        visibility: true,
        editability: true,
        accessGrants: { select: ACCESS_GRANT_SELECT },
        uploads: { select: { uploadId: true, kind: true } },
      },
    }),
    transaction.wikiPageTag.findMany({
      where: { pageId: { in: sourcePageIds } },
      select: { pageId: true, tag: { select: { name: true } } },
    }),
  ]);
  const contentById = new Map(contentRows.map((row) => [row.id, row]));
  const tagAssignmentsByPageId = Map.groupBy(
    tagAssignments,
    (assignment) => assignment.pageId,
  );

  const scopeColumns = params.targetContainer
    ? {
        namespace: WikiPageNamespace.EVENT,
        ...eventContainerColumns(params.targetContainer),
      }
    : {
        namespace: WikiPageNamespace.WIKI,
        eventId: null,
        templateId: null,
      };

  const tagsOf = async (sourcePageId: string) => {
    const tags = await findOrCreateWikiTags(
      transaction,
      (tagAssignmentsByPageId.get(sourcePageId) ?? []).map(
        (assignment) => assignment.tag.name,
      ),
      params.targetContainer,
      params.createdByEntityId,
    );
    return {
      tagIds: tags.map((tag) => tag.id),
      tagsText: toWikiPageTagsText(tags.map((tag) => tag.name)),
    };
  };

  const newIdBySourceId = new Map(params.initialIdBySourceId ?? []);
  const slugBySourceId = new Map<string, string>();
  const copiedPages: CopiedWikiPage[] = [];

  for (const entry of params.entries) {
    const parentId = entry.parentSourceId
      ? (newIdBySourceId.get(entry.parentSourceId) ?? null)
      : params.rootParentId;
    const content = contentById.get(entry.source.id);
    const { tagIds, tagsText } = await tagsOf(entry.source.id);

    const copy = await transaction.wikiPage.create({
      data: {
        title: entry.title,
        slug: entry.slug,
        parentId,
        ...scopeColumns,
        sortOrder: entry.sortOrder,
        sidebarMode: entry.source.sidebarMode,
        iconId: entry.source.iconId,
        content: content?.content ?? undefined,
        searchText: content?.searchText ?? "",
        tagsText,
        ydoc: content?.ydoc ?? undefined,
        uploads:
          content && content.uploads.length > 0
            ? { createMany: { data: content.uploads } }
            : undefined,
        tags:
          tagIds.length > 0
            ? {
                createMany: {
                  data: tagIds.map((tagId) => ({
                    tagId,
                    createdById: params.createdByEntityId,
                  })),
                },
              }
            : undefined,
        ...toWikiPagePermissionsCreateData(
          entry.permissions,
          params.createdByEntityId,
        ),
        ...(params.carryBriefingScopes && content
          ? {
              visibility: content.visibility,
              editability: content.editability,
              imageUploadability: entry.source.imageUploadability,
              attachmentUploadability: entry.source.attachmentUploadability,
            }
          : {}),
        createdById: params.createdByEntityId,
      },
      select: { id: true, slug: true },
    });

    /**
     * After the settings: the grants of a briefing page also write the old
     * scope columns of the transition, from the settings of the page
     */
    if (params.carryBriefingScopes && content)
      await replaceAccessGrantsInTransaction(
        transaction,
        { kind: AccessItemKind.BriefingPage, id: copy.id },
        remapBriefingPositionGrants(
          toAccessGrants(content.accessGrants),
          params.carryBriefingScopes.positionIdBySourceId,
        ),
        params.createdByEntityId,
      );

    newIdBySourceId.set(entry.source.id, copy.id);
    slugBySourceId.set(entry.source.id, copy.slug);
    copiedPages.push({
      id: copy.id,
      sourcePageId: entry.source.id,
      title: entry.title,
      parentId,
    });
  }

  return { copiedPages, newIdBySourceId, slugBySourceId };
};
