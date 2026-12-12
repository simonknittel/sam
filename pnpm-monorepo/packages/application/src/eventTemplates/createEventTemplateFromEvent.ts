import {
  EventDiscordPublishTarget,
  EventSource,
} from "@sam-monorepo/database/browser";
import type { Event } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  eventContainerColumns,
  toEventContainer,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError } from "../errors.js";
import {
  getEventVisibility,
  getEventVisibilityRoleIds,
} from "../events/eventAccessFields.js";
import { EventErrorMessage } from "../events/eventErrors.js";
import { eventNameSchema } from "../events/eventInputSchemas.js";
import {
  EVENT_MANAGE_GUARD_SELECT,
  requireManageableEvent,
} from "../events/eventManageGuard.js";
import { isEventManager } from "../events/eventMembership.js";
import { getEventPageUrl } from "../events/eventUrl.js";
import { idSchema } from "../pagination.js";
import { COPYABLE_UPLOAD_SELECT } from "../uploads/uploadCopy.js";
import { withSpan } from "../withSpan.js";
import {
  createEventTemplateCopy,
  type EventTemplateCopyFields,
} from "./eventTemplateCopy.js";

export const createEventTemplateFromEventInputSchema = z.object({
  source_event_id: idSchema,
  name: eventNameSchema,
});

export type CreateEventTemplateFromEventInput = z.infer<
  typeof createEventTemplateFromEventInputSchema
>;

export interface CreateEventTemplateFromEventOutput {
  readonly id: string;
  readonly name: string;
}

/**
 * Both columns NULL means the source is not published, which prefills "do not
 * publish". Keeping the three fields in one object satisfies the CHECK
 * constraint by construction (see migration publish_events_to_discord).
 */
const toDiscordPublishPrefill = (
  context: Pick<ApplicationContext, "urls">,
  event: Pick<
    Event,
    "id" | "discordPublishedChannelId" | "discordPublishedLocation"
  >,
): Pick<
  EventTemplateCopyFields,
  "discordPublishTarget" | "discordPublishChannelId" | "discordPublishLocation"
> => {
  if (event.discordPublishedChannelId)
    return {
      discordPublishTarget: EventDiscordPublishTarget.CHANNEL,
      discordPublishChannelId: event.discordPublishedChannelId,
      discordPublishLocation: null,
    };

  if (event.discordPublishedLocation)
    return {
      discordPublishTarget: EventDiscordPublishTarget.EXTERNAL,
      discordPublishChannelId: null,
      /**
       * A manager who left the location empty published to the event's own
       * URL, which the publication filled in and stored. Kept verbatim,
       * every event created from the template would point back at this
       * one — NULL is how the template says "the created event's own URL"
       * (see EventTemplate.discordPublishLocation).
       */
      discordPublishLocation:
        event.discordPublishedLocation ===
        getEventPageUrl(context.urls, event.id)
          ? null
          : event.discordPublishedLocation,
    };

  return {
    discordPublishTarget: null,
    discordPublishChannelId: null,
    discordPublishLocation: null,
  };
};

/**
 * Managing the event is the gate, not merely seeing it: the briefing's
 * MANAGERS-scoped pages and a disabled lineup are readable inside the resulting
 * template, so anything less would hand them to every viewer with
 * `event;create`. An event that is over is a source too.
 */
export const createEventTemplateFromEvent = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateEventTemplateFromEventInput,
): Promise<CreateEventTemplateFromEventOutput> =>
  withSpan(context, "createEventTemplateFromEvent", async () => {
    requirePermission(actor, "event", "read");
    requirePermission(actor, "event", "create");
    const citizenId = requireCitizen(actor).id;

    /**
     * Only app events: a Discord event has its cover on Discord's CDN
     * without an `Upload` row of its own.
     */
    const sourceEvent = await context.prisma.event.findUnique({
      where: {
        id: input.source_event_id,
        source: EventSource.APP,
        deletedAt: null,
      },
      select: {
        ...EVENT_MANAGE_GUARD_SELECT,
        name: true,
        description: true,
        coverImage: { select: COPYABLE_UPLOAD_SELECT },
        participationEnabled: true,
        applicationRequired: true,
        discordPublishedChannelId: true,
        discordPublishedLocation: true,
      },
    });
    if (!sourceEvent) throw new NotFoundError(EventErrorMessage.NotFound);
    requireManageableEvent(context, actor, sourceEvent, isEventManager, {
      ignoreFreeze: true,
    });

    const { template, positionCount, pageCount } =
      await createEventTemplateCopy(
        context,
        citizenId,
        {
          columns: eventContainerColumns(toEventContainer(sourceEvent.id)),
          coverImage: sourceEvent.coverImage,
          seedsMissingBriefingRoot: true,
        },
        {
          name: input.name,
          description: sourceEvent.description,
          /** The prefill of the visibility comes from the View grants */
          visibility: getEventVisibility(sourceEvent),
          visibilityRoleIds: getEventVisibilityRoleIds(sourceEvent),
          participationEnabled: sourceEvent.participationEnabled,
          applicationRequired: sourceEvent.applicationRequired,
          ...toDiscordPublishPrefill(context, sourceEvent),
        },
      );

    await context.audit.create([
      {
        type: AuditEventType.EVENT_TEMPLATE_CREATED_FROM_EVENT,
        data: {
          templateId: template.id,
          name: template.name,
          sourceEventId: sourceEvent.id,
          sourceEventName: sourceEvent.name,
          positionCount,
          pageCount,
        },
        createdById: actor.userId,
      },
    ]);

    return template;
  });
