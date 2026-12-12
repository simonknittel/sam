import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  collectWikiPageDescendants,
  isSameAccessGrants,
  mergeAccessGrants,
  WikiScopeKind,
  type AccessGrant,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { WikiPageAccessTier } from "./getAccessibleWikiPage.js";
import type { WikiContext, WikiContextPage } from "./wikiContext.js";
import { WikiErrorMessage } from "./wikiErrors.js";
import {
  requireWikiPageGranteesReadParent,
  requireWikiPageOwnerReadsParent,
} from "./wikiPageGranteeRules.js";
import {
  buildWikiPagePermissionsAuditEvents,
  runWikiPagePermissionsWrite,
  type WikiPagePermissionsWrite,
} from "./wikiPagePermissionsWrite.js";
import { collectWikiPageRolePrunes } from "./wikiPageRolePrunes.js";
import { findWikiPermissionRoles } from "./wikiPermissionRoles.js";
import { requireWikiPageOfScope } from "./wikiScope.js";

export enum WikiPageOwnerMode {
  /** The owner of the nearest ancestor with an owner */
  Inherit = "inherit",
  Explicit = "explicit",
}

/** A limit for the request */
const MAXIMUM_WIKI_PAGE_ACCESS_ROLES = 50;

const accessRoleIdsSchema = z
  .array(idSchema)
  .max(MAXIMUM_WIKI_PAGE_ACCESS_ROLES);

export const updateWikiPagePermissionsInputSchema = z.object({
  page_id: idSchema,
  visibility: z.enum(WikiPageVisibility),
  editability: z.enum(WikiPageEditability),
  image_uploadability: z.enum(WikiPageUploadability),
  attachment_uploadability: z.enum(WikiPageUploadability),
  read_role_ids: accessRoleIdsSchema,
  edit_role_ids: accessRoleIdsSchema,
  admin_role_ids: accessRoleIdsSchema,
  /**
   * Each cascade resets the tier of all descendants to INHERIT and removes
   * their grants of that tier
   */
  cascade_visibility: z.boolean(),
  cascade_editability: z.boolean(),
  /** Removes the Manage grants of all descendants (there is no tier) */
  cascade_admin_roles: z.boolean(),
  cascade_image_uploadability: z.boolean(),
  cascade_attachment_uploadability: z.boolean(),
  /** Resets the owner of all descendants to the inherited owner */
  cascade_owner: z.boolean(),
  owner_mode: z.enum(WikiPageOwnerMode),
  /** Required for `WikiPageOwnerMode.Explicit` */
  new_owner_id: idSchema.optional(),
});

export type UpdateWikiPagePermissionsInput = z.infer<
  typeof updateWikiPagePermissionsInputSchema
>;

export interface UpdateWikiPagePermissionsOutput {
  readonly page_id: string;
  /**
   * The number of the descendants that lost role grants, because the roles
   * cannot read the page above them after the update
   */
  readonly pruned_page_count: number;
}

export const updateWikiPagePermissions = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateWikiPagePermissionsInput,
): Promise<UpdateWikiPagePermissionsOutput> =>
  withSpan(context, "updateWikiPagePermissions", async () => {
    const { scope, page } = await requireWikiPageOfScope(
      context,
      actor,
      input.page_id,
      WikiPageAccessTier.Admin,
    );
    /** A page of a briefing has its own use case */
    if (scope.kind !== WikiScopeKind.Wiki)
      throw new NotFoundError(WikiErrorMessage.PageNotFound);

    /**
     * A top-level page cannot inherit: there is nothing to inherit from. A
     * child page cannot be public: the read access only narrows downwards,
     * thus "public" below a restricted page is a promise that the resolver
     * cannot keep.
     */
    if (
      !page.parentId &&
      (input.visibility === WikiPageVisibility.INHERIT ||
        input.editability === WikiPageEditability.INHERIT ||
        input.image_uploadability === WikiPageUploadability.INHERIT ||
        input.attachment_uploadability === WikiPageUploadability.INHERIT)
    )
      throw new ValidationError("A top-level page cannot inherit a tier");

    /**
     * The parent comes from the scope, and the write takes no lock of the
     * tree: a move of the page below a parent at the same time makes the
     * PUBLIC write fail the CHECK constraint `WikiPage_public_top_level_check`
     * (a known defect)
     */
    if (page.parentId && input.visibility === WikiPageVisibility.PUBLIC)
      throw new ValidationError("A child page cannot be public");

    /**
     * The inherited owner comes from the ancestors (child pages only: a
     * top-level page without an own owner has only the managers of
     * `wiki;manage`). An own owner must be an existing citizen. A deleted
     * citizen is accepted too (a known defect).
     */
    const newOwnerId =
      input.owner_mode === WikiPageOwnerMode.Inherit
        ? null
        : (input.new_owner_id ?? null);
    if (input.owner_mode === WikiPageOwnerMode.Explicit) {
      if (!newOwnerId)
        throw new ValidationError("An own owner needs a citizen");

      const owner = await context.prisma.citizen.findUnique({
        where: { id: newOwnerId },
        select: { id: true },
      });
      if (!owner) throw new ValidationError("The owner does not exist");
    }
    if (!page.parentId && !newOwnerId)
      throw new ValidationError("A top-level page needs an own owner");

    const previousOwnerId = scope.pagesById.get(page.id)?.ownerId ?? null;
    if (
      newOwnerId !== previousOwnerId &&
      !scope.permissions.get(page.id)?.canTransferOwner
    )
      throw new ForbiddenError(WikiErrorMessage.OwnerTransferForbidden);

    const roles = await findWikiPermissionRoles(context);
    const readRoleIds = [...new Set(input.read_role_ids)];
    const grants = toWikiPageGrants(
      input,
      readRoleIds,
      scope.pagesById.get(page.id)?.grants ?? [],
    );

    if (page.parentId) {
      await requireWikiPageGranteesReadParent(
        context,
        scope.allPages,
        page.parentId,
        grants.filter(({ grantee }) => grantee.kind === AccessGranteeKind.Role),
        roles,
      );

      if (newOwnerId)
        await requireWikiPageOwnerReadsParent(
          context,
          scope.allPages,
          page.parentId,
          newOwnerId,
        );
    }

    /**
     * The manager of a page manages its full subtree, thus there is no
     * descendant that the actor cannot change
     */
    const descendantIds = collectWikiPageDescendants(scope.pages, page.id);

    const ownerCascadeIds = input.cascade_owner
      ? descendantIds.filter((id) => scope.pagesById.get(id)?.ownerId !== null)
      : [];
    if (
      ownerCascadeIds.some((id) => !scope.permissions.get(id)?.canTransferOwner)
    )
      throw new ForbiddenError(WikiErrorMessage.OwnerTransferForbidden);

    const updatedPages = applyWikiPagePermissionsUpdate(scope, {
      input,
      pageId: page.id,
      grants,
      newOwnerId,
      cascadedIds: new Set(descendantIds),
      ownerCascadeIds: new Set(ownerCascadeIds),
    });

    /**
     * The descendants whose role grants give nothing after the update,
     * because this page or a cascade narrowed their access. The prunes come
     * from the pages as they are after the update. The descendants in the
     * trash are included, thus a restore cannot bring dead grants back.
     */
    const prunes = collectWikiPageRolePrunes(
      updatedPages,
      roles,
      collectWikiPageDescendants(scope.allPages, page.id),
    );
    const prunedPages = applyWikiPageRolePrunes(updatedPages, prunes);

    const write: WikiPagePermissionsWrite = {
      input,
      pageId: page.id,
      pagesById: scope.pagesById,
      readRoleIds,
      grantsByPageId: collectChangedGrants(scope, prunedPages, page.id),
      newOwnerId,
      descendantIds,
      ownerCascadeIds,
      prunes,
    };
    await runWikiPagePermissionsWrite(
      context,
      write,
      actor.citizen?.id ?? null,
    );
    await context.audit.create(
      buildWikiPagePermissionsAuditEvents(write, actor.userId),
    );

    return { page_id: page.id, pruned_page_count: prunes.length };
  });

/**
 * The role lists of the dialog as grants: read roles View, edit roles Edit,
 * admin roles Manage, merged to the highest level of each role. An edit role
 * counts only while the editability is RESTRICTED: as a grant it would also
 * give View (like `mapWikiPageAccessToFields()`). The citizen grants of the
 * page stay, because the dialog does not show them. An "everyone" grant goes:
 * the visibility PUBLIC of the dialog makes a page public.
 */
const toWikiPageGrants = (
  input: UpdateWikiPagePermissionsInput,
  readRoleIds: readonly string[],
  previousGrants: readonly AccessGrant[],
): AccessGrant[] => {
  const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
    grantee: { kind: AccessGranteeKind.Role, roleId },
    level,
  });

  return mergeAccessGrants([
    ...previousGrants.filter(
      ({ grantee }) => grantee.kind === AccessGranteeKind.Citizen,
    ),
    ...readRoleIds.map((roleId) => roleGrant(roleId, AccessLevel.View)),
    ...(input.editability === WikiPageEditability.RESTRICTED
      ? input.edit_role_ids.map((roleId) => roleGrant(roleId, AccessLevel.Edit))
      : []),
    ...input.admin_role_ids.map((roleId) =>
      roleGrant(roleId, AccessLevel.Manage),
    ),
  ]);
};

interface WikiPagePermissionsUpdate {
  readonly input: UpdateWikiPagePermissionsInput;
  readonly pageId: string;
  readonly grants: AccessGrant[];
  readonly newOwnerId: string | null;
  readonly cascadedIds: ReadonlySet<string>;
  readonly ownerCascadeIds: ReadonlySet<string>;
}

/** The pages of the global wiki as they are after the update */
const applyWikiPagePermissionsUpdate = (
  scope: WikiContext,
  {
    input,
    pageId,
    grants,
    newOwnerId,
    cascadedIds,
    ownerCascadeIds,
  }: WikiPagePermissionsUpdate,
): WikiContextPage[] => {
  /** A cascade removes the grants of the level of its tier */
  const removedLevels = new Set([
    ...(input.cascade_visibility ? [AccessLevel.View] : []),
    ...(input.cascade_editability ? [AccessLevel.Edit] : []),
    ...(input.cascade_admin_roles ? [AccessLevel.Manage] : []),
  ]);

  return scope.allPages.map((entry) => {
    if (entry.id === pageId)
      return {
        ...entry,
        visibility: input.visibility,
        editability: input.editability,
        imageUploadability: input.image_uploadability,
        attachmentUploadability: input.attachment_uploadability,
        ownerId: newOwnerId,
        grants,
      };

    if (!cascadedIds.has(entry.id)) return entry;

    return {
      ...entry,
      visibility: input.cascade_visibility
        ? WikiPageVisibility.INHERIT
        : entry.visibility,
      editability: input.cascade_editability
        ? WikiPageEditability.INHERIT
        : entry.editability,
      imageUploadability: input.cascade_image_uploadability
        ? WikiPageUploadability.INHERIT
        : entry.imageUploadability,
      attachmentUploadability: input.cascade_attachment_uploadability
        ? WikiPageUploadability.INHERIT
        : entry.attachmentUploadability,
      ownerId: ownerCascadeIds.has(entry.id) ? null : entry.ownerId,
      grants: entry.grants.filter(({ level }) => !removedLevels.has(level)),
    };
  });
};

const applyWikiPageRolePrunes = (
  pages: readonly WikiContextPage[],
  prunes: readonly { readonly pageId: string; readonly roleIds: string[] }[],
): WikiContextPage[] => {
  const prunedRoleIdsByPageId = new Map(
    prunes.map(({ pageId, roleIds }) => [pageId, new Set(roleIds)]),
  );

  return pages.map((entry) => {
    const prunedRoleIds = prunedRoleIdsByPageId.get(entry.id);
    if (!prunedRoleIds) return entry;

    return {
      ...entry,
      grants: entry.grants.filter(
        ({ grantee }) =>
          grantee.kind !== AccessGranteeKind.Role ||
          !prunedRoleIds.has(grantee.roleId),
      ),
    };
  });
};

/** The page itself, and each other page whose grants the update changes */
const collectChangedGrants = (
  scope: WikiContext,
  updatedPages: readonly WikiContextPage[],
  pageId: string,
): Map<string, readonly AccessGrant[]> =>
  new Map(
    updatedPages
      .filter(
        (entry) =>
          entry.id === pageId ||
          !isSameAccessGrants(
            entry.grants,
            scope.pagesById.get(entry.id)?.grants ?? [],
          ),
      )
      .map((entry) => [entry.id, entry.grants]),
  );
