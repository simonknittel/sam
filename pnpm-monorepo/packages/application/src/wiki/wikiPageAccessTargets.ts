import {
  AccessItemKind,
  AccessLevel,
  BRIEFING_PAGE_ACCESS,
  BriefingTier,
  WIKI_PAGE_ACCESS,
  WikiScopeKind,
  getBriefingAudience,
  isSameAccessGrants,
  toBriefingPageAccessFields,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { AccessTarget } from "../access/accessTarget.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  NotFoundError,
  ValidationError,
  rethrowRecordNotFound,
} from "../errors.js";
import {
  requireValidBriefingPageAccess,
  writeBriefingPageAccess,
  type BriefingPageAccessChange,
} from "./briefingPageAccessWrite.js";
import type { EventWikiContext } from "./eventWikiContext.js";
import { WikiPageAccessTier } from "./getAccessibleWikiPage.js";
import type { WikiContext } from "./wikiContext.js";
import { WikiErrorMessage } from "./wikiErrors.js";
import {
  requireWikiPageGranteesReadParent,
  requireWikiPageOwnerReadsParent,
} from "./wikiPageGranteeRules.js";
import {
  getWikiPageGrantsWithEveryone,
  isEveryoneGrant,
  toStoredWikiPageAccess,
} from "./wikiPagePublicVisibility.js";
import { findWikiPermissionRoles } from "./wikiPermissionRoles.js";
import { requireWikiPageOfScope } from "./wikiScope.js";

/**
 * A page of the global wiki. The visibility PUBLIC is the "everyone" grant
 * of the page (see `toStoredWikiPageAccess()`). A child page cannot be
 * public, and "everyone" cannot edit or manage. The other settings stay: a
 * View grant counts only while the visibility is RESTRICTED, an Edit grant
 * only while the editability is RESTRICTED.
 *
 * The grantees must read the parent page. The replacement does not prune
 * the grants of the descendants: the resolver gives nothing to a grantee who
 * cannot read the parent page.
 */
export const toWikiPageAccessTarget = (
  context: ApplicationContext,
  actor: Actor,
  scope: WikiContext,
  pageId: string,
): AccessTarget => {
  const page = scope.pagesById.get(pageId);
  const permissions = scope.permissions.get(pageId);
  if (!page || !permissions)
    throw new NotFoundError(WikiErrorMessage.PageNotFound);

  const updatedById = actor.citizen?.id ?? null;

  return {
    configuration: WIKI_PAGE_ACCESS,
    grants: getWikiPageGrantsWithEveryone(page),
    hasOwner: true,
    ownerId: page.ownerId,
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: permissions.canTransferOwner,
    auditScope: {},
    positionIds: new Set(),
    validateGrants: async (grants) => {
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
    },
    writeGrants: async (grants) => {
      const stored = toStoredWikiPageAccess(page.visibility, grants);
      await rethrowRecordNotFound(
        () =>
          context.prisma.$transaction(async (transaction) => {
            await transaction.wikiPage.update({
              where: { id: page.id },
              data: { visibility: stored.visibility, updatedById },
              select: { id: true },
            });
            await replaceAccessGrantsInTransaction(
              transaction,
              { kind: AccessItemKind.WikiPage, id: page.id },
              stored.grants,
              updatedById,
            );
          }),
        WikiErrorMessage.PageNotFound,
      );
    },
    validateOwner: async (ownerId) => {
      if (page.parentId)
        await requireWikiPageOwnerReadsParent(
          context,
          scope.allPages,
          page.parentId,
          ownerId,
        );
    },
    writeOwner: async (transaction, ownerId) => {
      await rethrowRecordNotFound(
        () =>
          transaction.wikiPage.update({
            where: { id: page.id },
            data: { ownerId, updatedById },
            select: { id: true },
          }),
        WikiErrorMessage.PageNotFound,
      );
    },
  };
};

/**
 * The grants name the audience for viewing and the audience for editing of
 * the page, within its settings (see `toBriefingPageAccessFields()`), and
 * follow the rules of the briefing dialog
 *
 * @throws ValidationError for grants that are not two audiences
 * @throws See `requireValidBriefingPageAccess()`
 */
const toBriefingPageAccessChange = (
  scope: EventWikiContext,
  page: EventWikiContext["allPages"][number],
  grants: readonly AccessGrant[],
): BriefingPageAccessChange => {
  const fields = {
    visibility: page.visibility,
    editability: page.editability,
    grants,
  };
  const view = getBriefingAudience(fields, BriefingTier.View);
  const edit = getBriefingAudience(fields, BriefingTier.Edit);
  const expected = toBriefingPageAccessFields(view, edit);
  if (
    expected.visibility !== page.visibility ||
    expected.editability !== page.editability ||
    !isSameAccessGrants(expected.grants, grants)
  )
    throw new ValidationError(WikiErrorMessage.BriefingGrantsNotAudiences);

  return requireValidBriefingPageAccess(scope, page, {
    view,
    edit,
    imageUploadability: page.imageUploadability,
    attachmentUploadability: page.attachmentUploadability,
  });
};

/**
 * A page of the briefing of an event or of an event template. The managers
 * of the event manage it; it has no owner to transfer. The positions of the
 * grants are positions of the lineup of the container.
 */
const toBriefingPageAccessTarget = (
  context: ApplicationContext,
  actor: Actor,
  scope: EventWikiContext,
  pageId: string,
): AccessTarget => {
  const page = scope.pagesById.get(pageId);
  const permissions = scope.permissions.get(pageId);
  if (!page || !permissions)
    throw new NotFoundError(WikiErrorMessage.PageNotFound);

  const refuseOwner = () =>
    Promise.reject(new Error("A briefing page has no owner"));

  return {
    configuration: BRIEFING_PAGE_ACCESS,
    grants: page.grants,
    hasOwner: false,
    ownerId: null,
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: false,
    auditScope: scope.event ? { eventId: scope.event.id } : {},
    positionIds: new Set(scope.positions.map((position) => position.id)),
    validateGrants: (grants) => {
      toBriefingPageAccessChange(scope, page, grants);

      return Promise.resolve();
    },
    writeGrants: async (grants) => {
      await writeBriefingPageAccess(
        context,
        actor,
        scope,
        page,
        toBriefingPageAccessChange(scope, page, grants),
      );
    },
    validateOwner: refuseOwner,
    writeOwner: refuseOwner,
  };
};

/**
 * A page of the global wiki or of a briefing, as the generic use cases of
 * the access see it. The kind must match the namespace of the page.
 *
 * @throws NotFoundError when the page does not exist, is in the trash, is
 * not of the kind, or the actor cannot read it
 */
export const loadWikiPageAccessTarget = async (
  context: ApplicationContext,
  actor: Actor,
  kind: AccessItemKind.WikiPage | AccessItemKind.BriefingPage,
  pageId: string,
): Promise<AccessTarget> => {
  const { scope } = await requireWikiPageOfScope(
    context,
    actor,
    pageId,
    WikiPageAccessTier.Read,
  );

  if (kind === AccessItemKind.WikiPage && scope.kind === WikiScopeKind.Wiki)
    return toWikiPageAccessTarget(context, actor, scope, pageId);

  if (
    kind === AccessItemKind.BriefingPage &&
    scope.kind === WikiScopeKind.Briefing
  )
    return toBriefingPageAccessTarget(context, actor, scope, pageId);

  throw new NotFoundError(WikiErrorMessage.PageNotFound);
};
