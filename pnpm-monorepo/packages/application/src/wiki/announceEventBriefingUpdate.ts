import {
  AuditEventType,
  BriefingAudienceKind,
  BriefingTier,
  getBriefingAudience,
  isBriefingAudienceAvailable,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.js";
import { EventErrorMessage } from "../events/eventErrors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import {
  buildEventWikiContext,
  type EventWikiContext,
} from "./eventWikiContext.js";
import { WikiErrorMessage } from "./wikiErrors.js";

export const announceEventBriefingUpdateInputSchema = z.object({
  event_id: idSchema,
});

export type AnnounceEventBriefingUpdateInput = z.infer<
  typeof announceEventBriefingUpdateInputSchema
>;

/**
 * Whether more citizens than the managers can read the briefing of the event
 * now: a manager published it (see `writeBriefingPageAccess()`), and the
 * viewing audience of its root page is still wider than the managers. An
 * audience of the participation reads like the managers while the
 * participation is turned off.
 */
export const isEventBriefingPublished = ({
  event,
  rootPage,
}: Pick<EventWikiContext, "event" | "rootPage">) => {
  if (event === null || event.briefingPublishedAt === null || !rootPage)
    return false;

  const audience = getBriefingAudience(rootPage, BriefingTier.View);
  return (
    audience.kind !== BriefingAudienceKind.Managers &&
    audience.kind !== BriefingAudienceKind.Inherit &&
    isBriefingAudienceAvailable(audience.kind, event.participationEnabled)
  );
};

/**
 * The pages save each edit at once, thus a manager decides when a change is
 * ready, and the edits send no notifications themselves
 */
export const announceEventBriefingUpdate = (
  context: ApplicationContext,
  actor: Actor,
  input: AnnounceEventBriefingUpdateInput,
): Promise<void> =>
  withSpan(context, "announceEventBriefingUpdate", async () => {
    const scope = await buildEventWikiContext(context, actor, input);
    if (!scope?.event) throw new NotFoundError(EventErrorMessage.NotFound);
    if (!scope.viewer.isEventManager)
      throw new ForbiddenError("The user cannot manage the briefing");
    // The router leaves out the citizen who announced, thus it needs the id
    const citizen = requireCitizen(actor);

    if (scope.frozen) throw new ConflictError(WikiErrorMessage.BriefingFrozen);
    if (!isEventBriefingPublished(scope))
      throw new ConflictError(WikiErrorMessage.BriefingNotPublished);

    await context.audit.create([
      {
        type: AuditEventType.EVENT_BRIEFING_UPDATE_ANNOUNCED,
        data: { eventId: scope.event.id },
        createdById: actor.userId,
      },
    ]);

    await triggerNotificationsAfterSave(context, [
      {
        type: "EventBriefingUpdated",
        payload: { eventId: scope.event.id, actorCitizenId: citizen.id },
      },
    ]);
  });
