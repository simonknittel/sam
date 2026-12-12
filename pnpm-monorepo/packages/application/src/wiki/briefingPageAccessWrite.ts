import { WikiPageUploadability } from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  BriefingAudienceKind,
  BriefingTier,
  getBriefingAudience,
  getEffectiveBriefingAudience,
  isBriefingAudienceAvailable,
  isBriefingAudienceWithin,
  isEventWikiRootPage,
  toBriefingPageAccessFields,
  type BriefingAudience,
} from "@sam-monorepo/domain";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  rethrowRecordNotFound,
} from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import type {
  EventWikiContext,
  EventWikiContextPage,
} from "./eventWikiContext.js";
import { WikiErrorMessage } from "./wikiErrors.js";

export interface BriefingPageAccessChange {
  readonly view: BriefingAudience;
  /**
   * The position of an editing audience POSITION can stay null: it is then
   * the position of the effective viewing audience, like in the dialog
   */
  readonly edit: BriefingAudience;
  readonly imageUploadability: WikiPageUploadability;
  readonly attachmentUploadability: WikiPageUploadability;
}

export interface BriefingPageAccessWriteResult {
  /** The change with the position of the editing audience filled in */
  readonly change: BriefingPageAccessChange;
  /** The change published the briefing (see `writeBriefingPageAccess()`) */
  readonly publishedBriefing: boolean;
}

const MANAGERS_AUDIENCE: BriefingAudience = {
  kind: BriefingAudienceKind.Managers,
  positionId: null,
};

const requirePosition = (scope: EventWikiContext, positionId: string) => {
  /**
   * A different user deleted the position after the dialog showed it, and
   * the dialog must show the positions of today
   */
  if (!scope.positions.some((position) => position.id === positionId))
    throw new NotFoundError(WikiErrorMessage.PositionNotFound);
};

/**
 * Checks the audiences of a briefing page: the root page cannot inherit, a
 * turned off participation offers no participants and no positions, a
 * position exists, and the editing audience stays inside the viewing
 * audience. INHERIT gives the effective audience of the parent: the value
 * that the setting has on the page.
 *
 * A change needs no cascade: the gate of the resolver on the parent limits
 * the children dynamically, other than the prunes of the global wiki. Thus
 * a narrower ancestor can leave the own editing audience of a descendant
 * wider than its effective viewing audience. No access leaks (the gate of
 * the parent refuses first), but the dialog of the descendant shows a
 * combination that this check does not accept.
 *
 * @returns The change with the position of the editing audience filled in
 * @throws ConflictError when the event of the briefing is over
 * @throws ValidationError for an audience that the page cannot have
 * @throws NotFoundError for a position that does not exist
 */
export const requireValidBriefingPageAccess = (
  scope: EventWikiContext,
  page: EventWikiContextPage,
  change: BriefingPageAccessChange,
): BriefingPageAccessChange => {
  if (scope.frozen) throw new ConflictError(WikiErrorMessage.BriefingFrozen);

  const { view, edit } = change;
  if (
    isEventWikiRootPage(page) &&
    (view.kind === BriefingAudienceKind.Inherit ||
      edit.kind === BriefingAudienceKind.Inherit ||
      change.imageUploadability === WikiPageUploadability.INHERIT ||
      change.attachmentUploadability === WikiPageUploadability.INHERIT)
  )
    throw new ValidationError("The root page cannot inherit a scope");

  /**
   * Like the dialog. Thus a change cannot publish the briefing to an
   * audience that does not exist.
   */
  if (
    scope.event &&
    !(
      isBriefingAudienceAvailable(
        view.kind,
        scope.event.participationEnabled,
      ) &&
      isBriefingAudienceAvailable(edit.kind, scope.event.participationEnabled)
    )
  )
    throw new ValidationError(WikiErrorMessage.ParticipationScopeUnavailable);

  if (view.kind === BriefingAudienceKind.Position) {
    if (!view.positionId)
      throw new ValidationError("The read scope POSITION needs a position");
    requirePosition(scope, view.positionId);
  }

  const submittedOrParent = (
    audience: BriefingAudience,
    tier: BriefingTier,
  ): BriefingAudience => {
    if (audience.kind !== BriefingAudienceKind.Inherit) return audience;
    if (!page.parentId) return MANAGERS_AUDIENCE;

    return getEffectiveBriefingAudience(scope, page.parentId, tier);
  };

  const effectiveView = submittedOrParent(view, BriefingTier.View);

  let editPositionId: string | null = null;
  if (edit.kind === BriefingAudienceKind.Position) {
    editPositionId =
      edit.positionId ??
      (effectiveView.kind === BriefingAudienceKind.Position
        ? effectiveView.positionId
        : null);
    if (!editPositionId)
      throw new ValidationError(
        "The edit scope POSITION needs a read scope POSITION",
      );
    if (edit.positionId) requirePosition(scope, edit.positionId);
  }

  const normalizedEdit: BriefingAudience = {
    kind: edit.kind,
    positionId: editPositionId,
  };
  const effectiveEdit = submittedOrParent(normalizedEdit, BriefingTier.Edit);
  if (!isBriefingAudienceWithin(effectiveEdit, effectiveView, scope.positions))
    throw new ValidationError(WikiErrorMessage.EditScopeWiderThanReadScope);

  return {
    ...change,
    view: {
      kind: view.kind,
      positionId:
        view.kind === BriefingAudienceKind.Position ? view.positionId : null,
    },
    edit: normalizedEdit,
  };
};

const isManagersOnly = (audience: BriefingAudience) =>
  audience.kind === BriefingAudienceKind.Managers ||
  audience.kind === BriefingAudienceKind.Inherit;

/**
 * Checks and writes the audiences and the upload tiers of a briefing page:
 * the settings, then the grants (which also write the old scope columns of
 * the transition), in one transaction. The caller checks that the actor
 * manages the page and writes the system log.
 *
 * The first viewing audience of the root page wider than the managers
 * publishes the briefing of an event: the tab appears for the new audience,
 * which gets a notification one time. The notification router reads the
 * root page at delivery, thus only the citizens that can read the briefing
 * then get it. The claim on `Event.briefingPublishedAt` is atomic (it
 * requires null) and commits together with the change. Thus two submits at
 * the same time cannot publish two times, and a failed change cannot use
 * the guard. A crash between the commit and the notification, or a failed
 * notification, loses the notification. This is better than the opposite
 * (a notification without a change). In a template the audiences are data
 * for the future event, and nobody gets a notification yet.
 *
 * @throws See `requireValidBriefingPageAccess()`
 * @throws NotFoundError when a different user deleted the page permanently
 */
export const writeBriefingPageAccess = async (
  context: ApplicationContext,
  actor: Actor,
  scope: EventWikiContext,
  page: EventWikiContextPage,
  submittedChange: BriefingPageAccessChange,
): Promise<BriefingPageAccessWriteResult> => {
  const change = requireValidBriefingPageAccess(scope, page, submittedChange);
  const fields = toBriefingPageAccessFields(change.view, change.edit);
  const updatedById = actor.citizen?.id ?? null;

  const previousPage = scope.pagesById.get(page.id) ?? page;
  const event = scope.event;
  const leavesManagers =
    event !== null &&
    isEventWikiRootPage(page) &&
    !isManagersOnly(change.view) &&
    isManagersOnly(getBriefingAudience(previousPage, BriefingTier.View));

  const publishedBriefing = await rethrowRecordNotFound(
    () =>
      context.prisma.$transaction(async (transaction) => {
        await transaction.wikiPage.update({
          where: { id: page.id },
          data: {
            visibility: fields.visibility,
            editability: fields.editability,
            imageUploadability: change.imageUploadability,
            attachmentUploadability: change.attachmentUploadability,
            updatedById,
          },
          select: { id: true },
        });
        await replaceAccessGrantsInTransaction(
          transaction,
          { kind: AccessItemKind.BriefingPage, id: page.id },
          fields.grants,
          updatedById,
        );

        if (!leavesManagers || !event) return false;

        const publishClaim = await transaction.event.updateMany({
          where: { id: event.id, briefingPublishedAt: null },
          data: { briefingPublishedAt: context.now() },
        });
        return publishClaim.count === 1;
      }),
    WikiErrorMessage.PageNotFound,
  );

  if (event && publishedBriefing)
    await triggerNotificationsAfterSave(context, [
      {
        type: "EventBriefingPublished",
        payload: { eventId: event.id, actorCitizenId: updatedById },
      },
    ]);

  return { change, publishedBriefing };
};
