import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  AuditEventType,
  toAuditAccessGrants,
  type AccessGrant,
  type AuditEventInput,
} from "@sam-monorepo/domain";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { ApplicationContext } from "../context.js";
import { rethrowRecordNotFound } from "../errors.js";
import type { UpdateWikiPagePermissionsInput } from "./updateWikiPagePermissions.js";
import type { WikiContextPage } from "./wikiContext.js";
import { WikiErrorMessage } from "./wikiErrors.js";
import type { WikiPageRolePrune } from "./wikiPageRolePrunes.js";

/** The audit value of a tier that a cascade does not change */
const UNCHANGED_TIER = "unchanged";

export interface WikiPagePermissionsWrite {
  readonly input: UpdateWikiPagePermissionsInput;
  readonly pageId: string;
  /** The stored visibility of the page (see `toStoredWikiPageAccess()`) */
  readonly visibility: WikiPageVisibility;
  /** The pages of the global wiki before the write, for the previous owners */
  readonly pagesById: ReadonlyMap<string, WikiContextPage>;
  /** The pages of the global wiki after the write, for the system log */
  readonly pagesAfterById: ReadonlyMap<string, WikiContextPage>;
  /**
   * The grants after the write of each page whose grants change: the page,
   * the descendants of a cascade and the pages of the prunes
   */
  readonly grantsByPageId: ReadonlyMap<string, readonly AccessGrant[]>;
  readonly newOwnerId: string | null;
  /** The descendants that are not in the trash */
  readonly descendantIds: string[];
  readonly ownerCascadeIds: string[];
  readonly prunes: WikiPageRolePrune[];
}

/**
 * One transaction: the settings first, then the grants, because the grants
 * of a page also write the old role rows of the transition
 */
export const runWikiPagePermissionsWrite = async (
  { prisma }: Pick<ApplicationContext, "prisma">,
  {
    input,
    pageId,
    visibility,
    grantsByPageId,
    newOwnerId,
    descendantIds,
    ownerCascadeIds,
  }: WikiPagePermissionsWrite,
  updatedById: string | null,
): Promise<void> => {
  const hasDescendants = descendantIds.length > 0;
  const descendantSettings = {
    ...(input.cascade_visibility
      ? { visibility: WikiPageVisibility.INHERIT }
      : {}),
    ...(input.cascade_editability
      ? { editability: WikiPageEditability.INHERIT }
      : {}),
    ...(input.cascade_image_uploadability
      ? { imageUploadability: WikiPageUploadability.INHERIT }
      : {}),
    ...(input.cascade_attachment_uploadability
      ? { attachmentUploadability: WikiPageUploadability.INHERIT }
      : {}),
  };

  await rethrowRecordNotFound(
    () =>
      prisma.$transaction(async (transaction) => {
        await transaction.wikiPage.update({
          where: { id: pageId },
          data: {
            visibility,
            editability: input.editability,
            imageUploadability: input.image_uploadability,
            attachmentUploadability: input.attachment_uploadability,
            ownerId: newOwnerId,
            updatedById,
          },
          select: { id: true },
        });

        if (ownerCascadeIds.length > 0)
          await transaction.wikiPage.updateMany({
            where: { id: { in: ownerCascadeIds } },
            data: { ownerId: null },
          });

        if (hasDescendants && Object.keys(descendantSettings).length > 0)
          await transaction.wikiPage.updateMany({
            where: { id: { in: descendantIds } },
            data: descendantSettings,
          });

        for (const [grantPageId, grants] of grantsByPageId)
          await replaceAccessGrantsInTransaction(
            transaction,
            { kind: AccessItemKind.WikiPage, id: grantPageId },
            grants,
            updatedById,
          );
      }),
    WikiErrorMessage.PageNotFound,
  );
};

export const buildWikiPagePermissionsAuditEvents = (
  {
    input,
    pageId,
    visibility,
    pagesById,
    pagesAfterById,
    newOwnerId,
    descendantIds,
    ownerCascadeIds,
    prunes,
  }: WikiPagePermissionsWrite,
  createdById: string,
): AuditEventInput[] => {
  const hasCascade =
    input.cascade_visibility ||
    input.cascade_editability ||
    input.cascade_admin_roles ||
    input.cascade_image_uploadability ||
    input.cascade_attachment_uploadability;
  const previousOwnerId = pagesById.get(pageId)?.ownerId ?? null;
  const grantsAfter = (id: string) =>
    toAuditAccessGrants(pagesAfterById.get(id)?.grants ?? []);

  return [
    {
      type: AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2,
      data: {
        pageId,
        visibility,
        editability: input.editability,
        imageUploadability: input.image_uploadability,
        attachmentUploadability: input.attachment_uploadability,
        grants: grantsAfter(pageId),
        cascaded: false,
      },
      createdById,
    },
    ...(hasCascade
      ? descendantIds.map((id): AuditEventInput => ({
          type: AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2,
          data: {
            pageId: id,
            visibility: input.cascade_visibility
              ? WikiPageVisibility.INHERIT
              : UNCHANGED_TIER,
            editability: input.cascade_editability
              ? WikiPageEditability.INHERIT
              : UNCHANGED_TIER,
            imageUploadability: input.cascade_image_uploadability
              ? WikiPageUploadability.INHERIT
              : UNCHANGED_TIER,
            attachmentUploadability: input.cascade_attachment_uploadability
              ? WikiPageUploadability.INHERIT
              : UNCHANGED_TIER,
            grants: grantsAfter(id),
            cascaded: true,
          },
          createdById,
        }))
      : []),
    ...prunes.map((prune): AuditEventInput => ({
      type: AuditEventType.WIKI_PAGE_ROLE_ACCESS_PRUNED,
      data: {
        pageId: prune.pageId,
        removedRoleIds: prune.roleIds,
        trigger: "PERMISSIONS_UPDATED",
      },
      createdById,
    })),
    ...(newOwnerId !== previousOwnerId
      ? [
          {
            type: AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED,
            data: { pageId, previousOwnerId, newOwnerId, cascaded: false },
            createdById,
          } satisfies AuditEventInput,
        ]
      : []),
    ...ownerCascadeIds.map((id): AuditEventInput => ({
      type: AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED,
      data: {
        pageId: id,
        previousOwnerId: pagesById.get(id)?.ownerId ?? null,
        newOwnerId: null,
        cascaded: true,
      },
      createdById,
    })),
  ];
};
