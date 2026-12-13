import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  AuditEventType,
  isSameAccessGrants,
  toAuditAccessGrants,
  type AccessGrant,
  type AuditEventInput,
} from "@sam-monorepo/domain";
import { AccessErrorMessage } from "../access/accessErrors.js";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
} from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import {
  ACCESS_OWNER_GRANT_WHERE,
  writeAccessOwnerInTransaction,
} from "../access/accessOwner.js";
import type { ApplicationContext } from "../context.js";
import {
  ConflictError,
  NotFoundError,
  rethrowRecordNotFound,
} from "../errors.js";
import type { UpdateWikiPagePermissionsInput } from "./updateWikiPagePermissions.js";
import { WikiErrorMessage } from "./wikiErrors.js";
import {
  applyWikiPageGrantsPlan,
  hasWikiPageGrantCascade,
  type WikiPageGrantsPlan,
} from "./wikiPageGrantsPlan.js";
import type { WikiPageRolePrune } from "./wikiPageRolePrunes.js";

/** The audit value of a tier that a cascade does not change */
const UNCHANGED_TIER = "unchanged";

export interface WikiPagePermissionsWrite {
  readonly input: UpdateWikiPagePermissionsInput;
  readonly pageId: string;
  /** The stored visibility of the page (see `toStoredWikiPageAccess()`) */
  readonly visibility: WikiPageVisibility;
  /** The owner of the page at the load */
  readonly previousOwnerId: string | null;
  readonly newOwnerId: string | null;
  /** The descendants that are not in the trash */
  readonly descendantIds: string[];
  /**
   * All descendants, also the pages in the trash: the prunes can change
   * their grants
   */
  readonly allDescendantIds: string[];
  /** The descendants that lose their own owner, with that owner */
  readonly ownerCascade: ReadonlyMap<string, string | null>;
  readonly grantsPlan: WikiPageGrantsPlan;
  readonly prunes: WikiPageRolePrune[];
}

interface LockedWikiPageRow {
  readonly id: string;
  readonly deletedAt: Date | null;
}

/**
 * Locks the rows of the page and of its descendants until the end of the
 * transaction. The order of the ids is the order of the locks, thus two
 * dialogs on overlapping subtrees cannot lock each other.
 */
const lockWikiPages = (
  transaction: Prisma.TransactionClient,
  pageIds: readonly string[],
) =>
  transaction.$queryRaw<
    LockedWikiPageRow[]
  >`SELECT "id", "deletedAt" FROM "WikiPage" WHERE "id" = ANY(${pageIds}) ORDER BY "id" FOR UPDATE`;

/** The own owner of the page. Null: the page has no own owner. */
const findOwnerId = async (
  transaction: Prisma.TransactionClient,
  pageId: string,
) => {
  const ownerGrant = await transaction.accessGrant.findFirst({
    where: { wikiPageId: pageId, ...ACCESS_OWNER_GRANT_WHERE },
    select: { granteeCitizenId: true },
  });

  return ownerGrant?.granteeCitizenId ?? null;
};

/** The grants of each page, without the owner grants */
const findGrantsByPageId = async (
  transaction: Prisma.TransactionClient,
  pageIds: readonly string[],
) => {
  const rows = await transaction.accessGrant.findMany({
    where: { wikiPageId: { in: [...pageIds] } },
    select: { wikiPageId: true, ...ACCESS_GRANT_SELECT },
  });
  const grantsByPageId = new Map<string, AccessGrant[]>(
    pageIds.map((pageId) => [pageId, []]),
  );
  for (const row of rows)
    if (row.wikiPageId)
      grantsByPageId.get(row.wikiPageId)?.push(...toAccessGrants([row]));

  return grantsByPageId;
};

/**
 * One transaction. It locks the page and its descendants, reads their grants
 * again and applies the plan to them, thus a parallel change of the grants
 * of a descendant stays. The owner of the page changes only when the dialog
 * changes it. The same for the own owners that the owner cascade removes.
 *
 * @returns The grants after the write of the page and of each descendant
 * @throws ConflictError when the owner of the page or of a page of the owner
 * cascade is no longer the owner that the dialog showed
 */
export const runWikiPagePermissionsWrite = async (
  { prisma }: Pick<ApplicationContext, "prisma">,
  {
    input,
    pageId,
    visibility,
    previousOwnerId,
    newOwnerId,
    descendantIds,
    allDescendantIds,
    ownerCascade,
    grantsPlan,
  }: WikiPagePermissionsWrite,
  updatedById: string | null,
): Promise<ReadonlyMap<string, readonly AccessGrant[]>> => {
  const lockedPageIds = [pageId, ...allDescendantIds];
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
  const changesOwner = newOwnerId !== previousOwnerId;

  return rethrowRecordNotFound(
    () =>
      prisma.$transaction(async (transaction) => {
        const lockedPages = await lockWikiPages(transaction, lockedPageIds);
        const lockedPage = lockedPages.find(({ id }) => id === pageId);
        if (!lockedPage || lockedPage.deletedAt !== null)
          throw new NotFoundError(WikiErrorMessage.PageNotFound);
        /**
         * Also when the dialog keeps the owner: the dialog removed the
         * citizen grants of the owner that it showed (see
         * `removeOwnerGrants()`), not the grants of a different owner. A
         * citizen grant of a different owner would break the rule of one
         * grant for each grantee.
         */
        if ((await findOwnerId(transaction, pageId)) !== previousOwnerId)
          throw new ConflictError(AccessErrorMessage.OwnerChanged);

        await transaction.wikiPage.update({
          where: { id: pageId },
          data: {
            visibility,
            editability: input.editability,
            imageUploadability: input.image_uploadability,
            attachmentUploadability: input.attachment_uploadability,
            updatedById,
          },
          select: { id: true },
        });

        /** Before the grants: the new owner loses the own citizen grants */
        if (changesOwner)
          await writeAccessOwnerInTransaction(
            transaction,
            { kind: AccessItemKind.WikiPage, id: pageId },
            { previousOwnerId, ownerId: newOwnerId, createdById: updatedById },
          );
        for (const [cascadedPageId, cascadedOwnerId] of ownerCascade)
          await writeAccessOwnerInTransaction(
            transaction,
            { kind: AccessItemKind.WikiPage, id: cascadedPageId },
            {
              previousOwnerId: cascadedOwnerId,
              ownerId: null,
              createdById: updatedById,
            },
          );

        if (
          descendantIds.length > 0 &&
          Object.keys(descendantSettings).length > 0
        )
          await transaction.wikiPage.updateMany({
            where: { id: { in: descendantIds } },
            data: descendantSettings,
          });

        /** The settings come first: the grants also write the old role rows */
        const grantsAfterByPageId = new Map<string, readonly AccessGrant[]>();
        for (const [grantPageId, grants] of await findGrantsByPageId(
          transaction,
          lockedPageIds,
        )) {
          const grantsAfter = applyWikiPageGrantsPlan(
            grantsPlan,
            grantPageId,
            grants,
          );
          grantsAfterByPageId.set(grantPageId, grantsAfter);
          if (
            grantPageId === pageId ||
            !isSameAccessGrants(grants, grantsAfter)
          )
            await replaceAccessGrantsInTransaction(
              transaction,
              { kind: AccessItemKind.WikiPage, id: grantPageId },
              grantsAfter,
              updatedById,
            );
        }

        return grantsAfterByPageId;
      }),
    WikiErrorMessage.PageNotFound,
  );
};

export const buildWikiPagePermissionsAuditEvents = (
  {
    input,
    pageId,
    visibility,
    previousOwnerId,
    newOwnerId,
    descendantIds,
    ownerCascade,
    grantsPlan,
    prunes,
  }: WikiPagePermissionsWrite,
  grantsAfterByPageId: ReadonlyMap<string, readonly AccessGrant[]>,
  createdById: string,
): AuditEventInput[] => {
  const hasCascade =
    hasWikiPageGrantCascade(grantsPlan.cascades) ||
    input.cascade_image_uploadability ||
    input.cascade_attachment_uploadability;
  const grantsAfter = (id: string) =>
    toAuditAccessGrants(grantsAfterByPageId.get(id) ?? []);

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
    ...[...ownerCascade].map(
      ([id, cascadedPreviousOwnerId]): AuditEventInput => ({
        type: AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED,
        data: {
          pageId: id,
          previousOwnerId: cascadedPreviousOwnerId,
          newOwnerId: null,
          cascaded: true,
        },
        createdById,
      }),
    ),
  ];
};
