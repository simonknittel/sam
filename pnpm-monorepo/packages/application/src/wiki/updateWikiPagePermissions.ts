import {
  WikiPageEditability,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  ACTIVE_CITIZEN_WHERE,
  collectWikiPageDescendants,
  findAccessGrantsProblem,
  isSameAccessGrants,
  mergeAccessGrants,
  WIKI_PAGE_ACCESS,
  WikiPageOwnerMode,
  WikiScopeKind,
  type AccessGrant,
} from "@sam-monorepo/domain";
import * as z from "zod";
import {
  AccessErrorMessage,
  getAccessGrantsProblemMessage,
} from "../access/accessErrors.js";
import { requireValidGrantees } from "../access/changeAccessGrants.js";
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
import {
  getWikiPageGrantsWithEveryone,
  isEveryoneGrant,
  toStoredWikiPageAccess,
} from "./wikiPagePublicVisibility.js";
import { collectWikiPageRolePrunes } from "./wikiPageRolePrunes.js";
import { findWikiPermissionRoles } from "./wikiPermissionRoles.js";
import { requireWikiPageOfScope } from "./wikiScope.js";

const roleIdsSchema = z.array(idSchema).max(WIKI_PAGE_ACCESS.maximumRoleGrants);

const citizenIdsSchema = z
  .array(idSchema)
  .max(WIKI_PAGE_ACCESS.maximumCitizenGrants);

/**
 * The tiers of the dialog: each list gives its roles and citizens the level
 * of the tier. A role or a citizen in more than one list gets the highest
 * level.
 */
export const updateWikiPagePermissionsInputSchema = z.object({
  page_id: idSchema,
  visibility: z.enum(WikiPageVisibility),
  editability: z.enum(WikiPageEditability),
  image_uploadability: z.enum(WikiPageUploadability),
  attachment_uploadability: z.enum(WikiPageUploadability),
  read_role_ids: roleIdsSchema,
  edit_role_ids: roleIdsSchema,
  admin_role_ids: roleIdsSchema,
  read_citizen_ids: citizenIdsSchema,
  edit_citizen_ids: citizenIdsSchema,
  admin_citizen_ids: citizenIdsSchema,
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
  /**
   * Omit it to keep the owner. Only the effective owner and `wiki;manage`
   * change the owner, thus the dialog of the other managers has no owner
   * fields.
   */
  owner_mode: z.enum(WikiPageOwnerMode).optional(),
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

/**
 * The owner after the update. A child page can inherit its owner; a
 * top-level page needs an own owner, but only a change of the owner checks
 * it: a page whose owner was deleted keeps its other settings changeable.
 *
 * @throws ValidationError for an owner that is not a citizen
 */
const findNewOwnerId = async (
  context: ApplicationContext,
  input: UpdateWikiPagePermissionsInput,
  page: { readonly parentId: string | null },
  previousOwnerId: string | null,
): Promise<string | null> => {
  switch (input.owner_mode) {
    case undefined:
      return previousOwnerId;

    case WikiPageOwnerMode.Inherit:
      if (!page.parentId)
        throw new ValidationError("A top-level page needs an own owner");
      return null;

    case WikiPageOwnerMode.Explicit: {
      if (!input.new_owner_id)
        throw new ValidationError("An own owner needs a citizen");
      if (input.new_owner_id === previousOwnerId) return previousOwnerId;

      const owner = await context.prisma.citizen.findFirst({
        where: { id: input.new_owner_id, ...ACTIVE_CITIZEN_WHERE },
        select: { id: true },
      });
      if (!owner) throw new ValidationError(AccessErrorMessage.OwnerNotFound);
      return owner.id;
    }

    default:
      throw new Error(
        `Unknown wiki page owner mode: ${input.owner_mode satisfies never}`,
      );
  }
};

/**
 * The checks of the grants of `changeAccessGrants()`, plus the rules of the
 * page tree: only a top-level page can have an "everyone" grant, only at
 * View (the visibility PUBLIC, see `toStoredWikiPageAccess()`), and the
 * grantees must read the parent page. The grants of the descendants stay:
 * the resolver gives nothing to a grantee who cannot read the parent page.
 */
const requireValidWikiPageGrants = async (
  context: ApplicationContext,
  actor: Actor,
  scope: WikiContext,
  page: WikiContextPage,
  grants: readonly AccessGrant[],
) => {
  const problem = findAccessGrantsProblem(WIKI_PAGE_ACCESS, grants);
  if (problem !== null)
    throw new ValidationError(getAccessGrantsProblemMessage(problem));

  await requireValidGrantees(
    context,
    actor,
    { grants: getWikiPageGrantsWithEveryone(page) },
    grants,
  );

  const everyoneGrant = grants.find(isEveryoneGrant);
  if (
    everyoneGrant &&
    (page.parentId !== null || everyoneGrant.level !== AccessLevel.View)
  )
    throw new ValidationError(WikiErrorMessage.PublicOnlyOnTopLevelPage);

  if (page.parentId)
    await requireWikiPageGranteesReadParent(
      context,
      scope.allPages,
      page.parentId,
      grants,
      await findWikiPermissionRoles(context),
    );
};

/**
 * The permission dialog of a page of the global wiki: the settings, the
 * grants of the roles and citizens, the owner and the cascades in one
 * transaction. The generic `changeAccessGrants()` and
 * `transferAccessOwner()` do not fit: the dialog also changes the settings,
 * resets the descendants and prunes their dead role grants, and all of this
 * must be one write. The grants pass the same checks.
 */
export const updateWikiPagePermissions = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateWikiPagePermissionsInput,
): Promise<UpdateWikiPagePermissionsOutput> =>
  withSpan(context, "updateWikiPagePermissions", async () => {
    const { scope, page: scopePage } = await requireWikiPageOfScope(
      context,
      actor,
      input.page_id,
      WikiPageAccessTier.Admin,
    );
    /** A page of a briefing has its own use case */
    if (scope.kind !== WikiScopeKind.Wiki)
      throw new NotFoundError(WikiErrorMessage.PageNotFound);
    const page = scope.pagesById.get(scopePage.id);
    const permissions = scope.permissions.get(scopePage.id);
    if (!page || !permissions)
      throw new NotFoundError(WikiErrorMessage.PageNotFound);

    /**
     * A top-level page cannot inherit: there is nothing to inherit from. A
     * child page cannot be public (see `requireValidWikiPageGrants()`).
     */
    if (
      !page.parentId &&
      (input.visibility === WikiPageVisibility.INHERIT ||
        input.editability === WikiPageEditability.INHERIT ||
        input.image_uploadability === WikiPageUploadability.INHERIT ||
        input.attachment_uploadability === WikiPageUploadability.INHERIT)
    )
      throw new ValidationError("A top-level page cannot inherit a tier");

    const previousOwnerId = page.ownerId;
    const newOwnerId = await findNewOwnerId(
      context,
      input,
      page,
      previousOwnerId,
    );
    if (newOwnerId !== previousOwnerId) {
      if (!permissions.canTransferOwner)
        throw new ForbiddenError(WikiErrorMessage.OwnerTransferForbidden);
      /** Else the owner would manage a page that they cannot reach */
      if (newOwnerId && page.parentId)
        await requireWikiPageOwnerReadsParent(
          context,
          scope.allPages,
          page.parentId,
          newOwnerId,
        );
    }

    /**
     * The parent comes from the scope, and the write takes no lock of the
     * tree: a move of the page below a parent at the same time makes the
     * PUBLIC write fail the CHECK constraint `WikiPage_public_top_level_check`
     * (a known defect)
     */
    const stored = toStoredWikiPageAccess(
      input.visibility,
      getWikiPageGrantsWithEveryone({
        visibility: input.visibility,
        grants: toWikiPageGrants(input),
      }),
    );
    await requireValidWikiPageGrants(
      context,
      actor,
      scope,
      page,
      getWikiPageGrantsWithEveryone(stored),
    );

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
      visibility: stored.visibility,
      grants: stored.grants,
      newOwnerId,
      cascadedIds: new Set(descendantIds),
      ownerCascadeIds: new Set(ownerCascadeIds),
    });

    /**
     * The descendants whose role grants give nothing after the update,
     * because this page or a cascade narrowed their access. The prunes come
     * from the pages as they are after the update. The descendants in the
     * trash are included, thus a restore cannot bring dead grants back. The
     * citizen grants stay: the resolver gives nothing to a citizen who
     * cannot read the parent page, and the dialog shows them.
     */
    const prunes = collectWikiPageRolePrunes(
      updatedPages,
      await findWikiPermissionRoles(context),
      collectWikiPageDescendants(scope.allPages, page.id),
    );
    const prunedPages = applyWikiPageRolePrunes(updatedPages, prunes);

    const write: WikiPagePermissionsWrite = {
      input,
      pageId: page.id,
      visibility: stored.visibility,
      pagesById: scope.pagesById,
      pagesAfterById: new Map(prunedPages.map((entry) => [entry.id, entry])),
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
 * The lists of the dialog as grants: read View, edit Edit, admin Manage,
 * merged to the highest level of each grantee. An edit list counts only
 * while the editability is RESTRICTED: as a grant it would also give View
 * (like `mapWikiPageAccessToFields()`).
 */
const toWikiPageGrants = (
  input: UpdateWikiPagePermissionsInput,
): AccessGrant[] => {
  const roleGrants = (roleIds: readonly string[], level: AccessLevel) =>
    roleIds.map((roleId): AccessGrant => ({
      grantee: { kind: AccessGranteeKind.Role, roleId },
      level,
    }));
  const citizenGrants = (citizenIds: readonly string[], level: AccessLevel) =>
    citizenIds.map((citizenId): AccessGrant => ({
      grantee: { kind: AccessGranteeKind.Citizen, citizenId },
      level,
    }));
  const isEditRestricted = input.editability === WikiPageEditability.RESTRICTED;

  return mergeAccessGrants([
    ...roleGrants(input.read_role_ids, AccessLevel.View),
    ...citizenGrants(input.read_citizen_ids, AccessLevel.View),
    ...(isEditRestricted
      ? [
          ...roleGrants(input.edit_role_ids, AccessLevel.Edit),
          ...citizenGrants(input.edit_citizen_ids, AccessLevel.Edit),
        ]
      : []),
    ...roleGrants(input.admin_role_ids, AccessLevel.Manage),
    ...citizenGrants(input.admin_citizen_ids, AccessLevel.Manage),
  ]);
};

interface WikiPagePermissionsUpdate {
  readonly input: UpdateWikiPagePermissionsInput;
  readonly pageId: string;
  /** The stored visibility (see `toStoredWikiPageAccess()`) */
  readonly visibility: WikiPageVisibility;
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
    visibility,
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
        visibility,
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
