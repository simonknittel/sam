import {
  EventActivityType,
  EventSource,
  EventVisibility,
} from "@sam-monorepo/database/browser";
import {
  AccessItemKind,
  AuditEventType,
  EventApplicationAnswer,
  getAccessManagers,
  mapEventVisibilityToGrants,
  type AuditEventInput,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { toAccessGrants } from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  DATE_TIME_INPUT_DESCRIPTION,
  dateTimeInputSchema,
} from "../dateTime.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../errors.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import {
  clearEventParticipation,
  NO_CLEARED_EVENT_PARTICIPATION,
  PARTICIPATION_DISABLED_REASON,
} from "./clearEventParticipation.js";
import {
  getEventVisibility,
  getEventVisibilityRoleIds,
  replaceEventViewGrants,
  toAccessGrantRows,
} from "./eventAccessFields.js";
import { createEventActivity } from "./eventActivity.js";
import {
  buildApplicationAnsweredNotifications,
  buildApplicationAuditEvents,
  closeOpenApplications,
  NO_ADMITTED_APPLICANTS,
  type ClosedApplications,
} from "./eventApplications.js";
import { buildEventChangeNotifications } from "./eventChangeNotifications.js";
import { requireDescriptionFitsDiscord } from "./eventDescription.js";
import {
  DiscordSyncOutcome,
  syncEventDiscordPublication,
  type DiscordSyncResult,
} from "./eventDiscordPublication.js";
import { EventErrorMessage } from "./eventErrors.js";
import {
  eventDescriptionSchema,
  eventNameSchema,
  eventVisibilitySchema,
  visibilityRoleIdsSchema,
} from "./eventInputSchemas.js";
import { buildInvitationAuditEvents } from "./eventInvitations.js";
import { EVENT_MANAGE_GUARD_SELECT } from "./eventManageGuard.js";
import {
  isAllowedToManagePositions,
  isEventUpdatable,
} from "./eventManageRules.js";
import { isEventManager, isEventViewer } from "./eventMembership.js";
import { toEventVisibility } from "./eventOutput.js";
import { resolveVisibilityRoleIds } from "./eventVisibilityRoles.js";
import { loadEventOutput, type GetEventOutput } from "./getEvent.js";

export enum EventChange {
  Name = "name",
  Description = "description",
  /** The start or the end */
  Schedule = "schedule",
  /** The visibility or the visibility roles */
  Visibility = "visibility",
  LineupEnabled = "lineup_enabled",
  ParticipationEnabled = "participation_enabled",
  ApplicationRequired = "application_required",
}

/**
 * Only the fields of the input change. The participation of a Discord event is
 * always on and needs no application: its sign-ups come from Discord.
 */
export const updateEventInputSchema = z.object({
  event_id: idSchema,
  name: eventNameSchema.optional(),
  description: eventDescriptionSchema.optional(),
  start_time: dateTimeInputSchema.optional(),
  end_time: dateTimeInputSchema
    .optional()
    .describe(`After the start. ${DATE_TIME_INPUT_DESCRIPTION}`),
  visibility: eventVisibilitySchema.optional(),
  visibility_role_ids: visibilityRoleIdsSchema
    .optional()
    .describe(
      "The role ids (from list_roles) that see a restricted event. Without it, a restricted event keeps its roles.",
    ),
  lineup_enabled: z
    .boolean()
    .optional()
    .describe(
      "True shows the lineup to the participants and notifies them, false hides it again. Needs can_manage_positions and participation_enabled.",
    ),
  participation_enabled: z
    .boolean()
    .optional()
    .describe(
      "Only for an event of SAM (source app). False cancels all sign-ups (each participant gets a notification), withdraws the open invitations and applications, removes the assigned citizens and the applications of all positions (the positions stay) and hides the lineup; while it is false, nobody can sign up, apply or be added. True opens the sign-up again, but restores nothing. Needs can_manage and can_manage_positions.",
    ),
  application_required: z
    .boolean()
    .optional()
    .describe(
      "Only for an event of SAM (source app). True: a citizen cannot sign up without an invitation, but applies, and a manager approves or declines the application. False approves all open applications: each applicant is signed up and gets a notification. An applicant who cannot see the event anymore is not signed up; the application is withdrawn.",
    ),
});

export type UpdateEventInput = z.infer<typeof updateEventInputSchema>;

export interface UpdateEventOptions {
  /**
   * The caller tells the user that a restricted event stays visible on Discord.
   * Without it, a changed name, description or schedule and a restriction of an
   * event that is published on Discord are refused: else the Discord event
   * would show outdated data, or the user would not know that the guild still
   * sees the event.
   */
  readonly syncsDiscordPublication?: boolean;
}

export interface UpdateEventDiscordResult {
  /** Null when the name, the description and the schedule did not change */
  readonly sync: DiscordSyncResult | null;
  /**
   * True when the update made the event restricted and the event is still
   * published: the guild keeps seeing it
   */
  readonly staysVisibleOnDiscord: boolean;
}

export interface UpdateEventOutput {
  readonly event: GetEventOutput;
  readonly changes: EventChange[];
  readonly discord?: UpdateEventDiscordResult;
}

const NO_DISCORD_CHANGE: UpdateEventDiscordResult = {
  sync: null,
  staysVisibleOnDiscord: false,
};

const DETAIL_FIELDS = [
  "name",
  "description",
  "start_time",
  "end_time",
  "visibility",
  "visibility_role_ids",
] as const satisfies readonly (keyof UpdateEventInput)[];

/** The changes that the event page and the Discord event show */
const CONTENT_CHANGES: ReadonlySet<EventChange> = new Set([
  EventChange.Name,
  EventChange.Description,
  EventChange.Schedule,
]);

/** They write no detail field */
const SWITCH_CHANGES: ReadonlySet<EventChange> = new Set([
  EventChange.LineupEnabled,
  EventChange.ParticipationEnabled,
  EventChange.ApplicationRequired,
]);

const toSortedKey = (roleIds: readonly string[]) =>
  roleIds.toSorted().join(",");

export const updateEvent = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateEventInput,
  { syncsDiscordPublication = false }: UpdateEventOptions = {},
): Promise<UpdateEventOutput> =>
  withSpan(context, "updateEvent", async () => {
    const changesDetails = DETAIL_FIELDS.some(
      (field) => input[field] !== undefined,
    );
    const changesLineup = input.lineup_enabled !== undefined;
    const changesParticipation = input.participation_enabled !== undefined;
    const changesApplication = input.application_required !== undefined;

    const event = await context.prisma.event.findUnique({
      where: {
        id: input.event_id,
        deletedAt: null,
      },
      select: {
        ...EVENT_MANAGE_GUARD_SELECT,
        source: true,
        name: true,
        description: true,
        lineupEnabled: true,
        participationEnabled: true,
        applicationRequired: true,
        discordPublishedId: true,
      },
    });
    // `isEventViewer()` leaves `event;read` to its callers
    if (
      !event ||
      !actor.authorize("event", "read") ||
      !isEventViewer(actor, event)
    )
      throw new NotFoundError(EventErrorMessage.NotFound);
    if (
      (changesDetails || changesParticipation || changesApplication) &&
      event.source !== EventSource.APP
    )
      throw new ConflictError(EventErrorMessage.DiscordEvent);
    if (!isEventUpdatable(event, context.now()))
      throw new ConflictError(EventErrorMessage.EventEnded);
    if ((changesDetails || changesApplication) && !isEventManager(actor, event))
      throw new ForbiddenError("The user cannot manage the event");
    if (changesLineup && !isAllowedToManagePositions(actor, event))
      throw new ForbiddenError("The user cannot manage the lineup");
    /**
     * The switch to false cancels all sign-ups, thus it needs the rule of
     * the removal of participants too, not only the one of the lineup
     */
    if (
      changesParticipation &&
      !(
        isEventManager(actor, event) && isAllowedToManagePositions(actor, event)
      )
    )
      throw new ForbiddenError("The user cannot manage the participation");
    const citizenId = actor.citizen?.id ?? null;

    const startTime = input.start_time ?? event.startTime;
    const endTime = input.end_time ?? event.endTime;
    if (changesDetails && (endTime === null || endTime <= startTime))
      throw new ValidationError(EventErrorMessage.EndBeforeStart);
    requireDescriptionFitsDiscord(context, input.description);

    const previousVisibility = getEventVisibility(event);
    const visibility = input.visibility
      ? toEventVisibility(input.visibility)
      : previousVisibility;
    const previousRoleIds = getEventVisibilityRoleIds(event);
    /**
     * Only a change of the visibility checks it: a restricted event can have
     * a manager role as the only role that sees it
     */
    const visibilityRoleIds =
      input.visibility !== undefined || input.visibility_role_ids !== undefined
        ? await resolveVisibilityRoleIds(
            context,
            actor,
            visibility,
            input.visibility_role_ids ?? previousRoleIds,
            previousRoleIds,
            getAccessManagers(toAccessGrants(event.accessGrants)).roleIds
              .length > 0,
          )
        : previousRoleIds;

    const name = input.name ?? event.name;
    const description =
      input.description === undefined
        ? event.description
        : input.description || null;

    const changesStartTime = startTime.getTime() !== event.startTime.getTime();
    const changesEndTime = endTime?.getTime() !== event.endTime?.getTime();

    const changes: EventChange[] = [];
    if (name !== event.name) changes.push(EventChange.Name);
    if (description !== event.description)
      changes.push(EventChange.Description);
    if (changesStartTime || changesEndTime) changes.push(EventChange.Schedule);
    if (
      visibility !== previousVisibility ||
      toSortedKey(previousRoleIds) !== toSortedKey(visibilityRoleIds)
    )
      changes.push(EventChange.Visibility);
    if (changesLineup && input.lineup_enabled !== event.lineupEnabled)
      changes.push(EventChange.LineupEnabled);
    const participationEnabled =
      input.participation_enabled ?? event.participationEnabled;
    if (participationEnabled !== event.participationEnabled)
      changes.push(EventChange.ParticipationEnabled);
    const applicationRequired =
      input.application_required ?? event.applicationRequired;
    if (applicationRequired !== event.applicationRequired)
      changes.push(EventChange.ApplicationRequired);

    const changesContent = changes.some((change) =>
      CONTENT_CHANGES.has(change),
    );
    const changesDetailFields = changes.some(
      (change) => !SWITCH_CHANGES.has(change),
    );
    const changesLineupEnabled = changes.includes(EventChange.LineupEnabled);
    const changesParticipationEnabled = changes.includes(
      EventChange.ParticipationEnabled,
    );
    const changesApplicationRequired = changes.includes(
      EventChange.ApplicationRequired,
    );

    /**
     * The lineup is hidden while the participation is off, thus its switch
     * keeps the stored value
     */
    if (changesLineupEnabled && !participationEnabled)
      throw new ConflictError(EventErrorMessage.ParticipationDisabled);

    if (changes.length <= 0)
      return {
        event: await loadEventOutput(context, actor, event.id),
        changes,
        ...(syncsDiscordPublication ? { discord: NO_DISCORD_CHANGE } : {}),
      };

    const changesVisibility = changes.includes(EventChange.Visibility);
    const restrictsVisibility =
      changesVisibility && visibility === EventVisibility.RESTRICTED;
    /** The visibility replaces the View grants, the managers stay */
    const grants = changesVisibility
      ? replaceEventViewGrants(
          toAccessGrants(event.accessGrants),
          mapEventVisibilityToGrants(visibility, visibilityRoleIds),
        )
      : toAccessGrants(event.accessGrants);
    if (
      (changesContent || restrictsVisibility) &&
      event.discordPublishedId !== null &&
      !syncsDiscordPublication
    )
      throw new ConflictError(EventErrorMessage.PublishedOnDiscord);

    const { clearedParticipation, closedApplications } =
      await context.prisma.$transaction(async (transaction) => {
        await transaction.event.update({
          where: {
            id: event.id,
          },
          data: {
            ...(changesDetailFields
              ? {
                  name,
                  description,
                  startTime,
                  endTime,
                }
              : {}),
            ...(changesLineupEnabled
              ? { lineupEnabled: input.lineup_enabled }
              : {}),
            ...(changesParticipationEnabled ? { participationEnabled } : {}),
            ...(changesApplicationRequired ? { applicationRequired } : {}),
          },
        });

        if (changesVisibility)
          await replaceAccessGrantsInTransaction(
            transaction,
            { kind: AccessItemKind.Event, id: event.id },
            grants,
            citizenId,
          );

        if (changes.includes(EventChange.Name))
          await createEventActivity(transaction, {
            eventId: event.id,
            citizenId,
            type: EventActivityType.TITLE_UPDATED,
            payload: {
              previousName: event.name,
              newName: name,
            },
          });

        if (changes.includes(EventChange.Description))
          await createEventActivity(transaction, {
            eventId: event.id,
            citizenId,
            type: EventActivityType.DESCRIPTION_UPDATED,
            payload: null,
          });

        if (changes.includes(EventChange.Schedule))
          await createEventActivity(transaction, {
            eventId: event.id,
            citizenId,
            type: EventActivityType.SCHEDULE_UPDATED,
            payload: {
              previousStartTime: event.startTime.toISOString(),
              newStartTime: startTime.toISOString(),
              previousEndTime: event.endTime?.toISOString() ?? null,
              newEndTime: endTime?.toISOString() ?? null,
            },
          });

        /**
         * The activity feed only exists on app events; recorded in both
         * directions, rendered as "published"/"withdrawn".
         */
        if (changesLineupEnabled && event.source === EventSource.APP)
          await createEventActivity(transaction, {
            eventId: event.id,
            citizenId,
            type: EventActivityType.LINEUP_TOGGLED,
            payload: { enabled: input.lineup_enabled === true },
          });

        // The switch to true restores nothing
        const cleared =
          changesParticipationEnabled && !participationEnabled
            ? await clearEventParticipation(transaction, {
                eventId: event.id,
                cancelledById: citizenId,
                cancelledAt: context.now(),
              })
            : NO_CLEARED_EVENT_PARTICIPATION;

        if (changesParticipationEnabled)
          await createEventActivity(transaction, {
            eventId: event.id,
            citizenId,
            type: EventActivityType.PARTICIPATION_TOGGLED,
            payload: {
              enabled: participationEnabled,
              cancelledParticipantCount: cleared.cancelledParticipantCount,
            },
          });

        /**
         * The update of the row above locked the event, thus no new
         * application can come before the approval. While the participation
         * is off, there is no open application: its switch withdrew them.
         */
        const closed: ClosedApplications =
          changesApplicationRequired && !applicationRequired
            ? await closeOpenApplications(
                transaction,
                context.prisma,
                {
                  id: event.id,
                  ownerId: event.ownerId,
                  deletedAt: event.deletedAt,
                  accessGrants: toAccessGrantRows(grants),
                },
                { actorId: citizenId, closedAt: context.now() },
              )
            : { ...NO_ADMITTED_APPLICANTS, withdrawnApplications: [] };

        if (changesApplicationRequired)
          await createEventActivity(transaction, {
            eventId: event.id,
            citizenId,
            type: EventActivityType.APPLICATION_REQUIREMENT_TOGGLED,
            payload: {
              enabled: applicationRequired,
              approvedApplicationCount: closed.approvedApplications.length,
            },
          });

        return { clearedParticipation: cleared, closedApplications: closed };
      });

    const auditEvents: AuditEventInput[] = [];
    if (changesContent)
      auditEvents.push({
        type: AuditEventType.EVENT_UPDATED_IN_APP,
        data: {
          eventId: event.id,
          changedFields: changes.flatMap((change) =>
            CONTENT_CHANGES.has(change) ? [change] : [],
          ),
        },
        createdById: actor.userId,
      });
    if (changes.includes(EventChange.Visibility))
      auditEvents.push({
        type: AuditEventType.EVENT_VISIBILITY_UPDATED,
        data: {
          eventId: event.id,
          visibility,
          roleIds: visibilityRoleIds,
        },
        createdById: actor.userId,
      });
    if (changesLineupEnabled)
      auditEvents.push({
        type: AuditEventType.EVENT_LINEUP_STATUS_CHANGED,
        data: {
          eventId: event.id,
          enabled: input.lineup_enabled === true,
        },
        createdById: actor.userId,
      });
    if (changesParticipationEnabled)
      auditEvents.push({
        type: AuditEventType.EVENT_PARTICIPATION_STATUS_CHANGED,
        data: {
          eventId: event.id,
          enabled: participationEnabled,
          cancelledParticipantCount:
            clearedParticipation.cancelledParticipantCount,
          clearedPositionCount: clearedParticipation.clearedPositionCount,
          deletedApplicationCount: clearedParticipation.deletedApplicationCount,
        },
        createdById: actor.userId,
      });
    if (changesApplicationRequired)
      auditEvents.push({
        type: AuditEventType.EVENT_APPLICATION_REQUIREMENT_CHANGED,
        data: {
          eventId: event.id,
          enabled: applicationRequired,
        },
        createdById: actor.userId,
      });
    auditEvents.push(
      ...buildInvitationAuditEvents(
        AuditEventType.EVENT_INVITATION_WITHDRAWN,
        event.id,
        [
          ...clearedParticipation.withdrawnInvitations,
          ...closedApplications.withdrawnInvitations,
        ],
        actor.userId,
      ),
      ...buildApplicationAuditEvents(
        AuditEventType.EVENT_APPLICATION_WITHDRAWN,
        event.id,
        [
          ...clearedParticipation.withdrawnApplications,
          ...closedApplications.withdrawnApplications,
        ],
        actor.userId,
      ),
      ...buildApplicationAuditEvents(
        AuditEventType.EVENT_APPLICATION_APPROVED,
        event.id,
        closedApplications.approvedApplications,
        actor.userId,
      ),
    );
    await context.audit.create(auditEvents);

    const notifications = buildEventChangeNotifications(event.id, citizenId, {
      startTime: changesStartTime,
      endTime: changesEndTime,
      details:
        changes.includes(EventChange.Name) ||
        changes.includes(EventChange.Description),
    });
    if (changesLineupEnabled && input.lineup_enabled)
      notifications.push({
        type: "EventLineupEnabled",
        payload: { eventId: event.id, actorCitizenId: citizenId },
      });
    for (const cancelledCitizenId of clearedParticipation.cancelledCitizenIds)
      if (cancelledCitizenId !== citizenId)
        notifications.push({
          type: "EventParticipationRemoved",
          payload: {
            eventId: event.id,
            citizenId: cancelledCitizenId,
            reason: PARTICIPATION_DISABLED_REASON,
          },
        });
    notifications.push(
      ...buildApplicationAnsweredNotifications(
        event.id,
        closedApplications.approvedApplications,
        EventApplicationAnswer.Approved,
        { reason: null, actorCitizenId: citizenId },
      ),
    );
    await triggerNotificationsAfterSave(context, notifications);

    const discord = syncsDiscordPublication
      ? await syncDiscordAfterUpdate(context, event.id, {
          changesContent,
          restrictsVisibility,
        })
      : null;

    return {
      event: await loadEventOutput(context, actor, event.id),
      changes,
      ...(discord ? { discord } : {}),
    };
  });

/**
 * The guild keeps seeing a published event that becomes restricted. The caller
 * says it out loud rather than silently unpublishing, which would be a surprise
 * of its own. The publish state is read after the sync, because a sync can
 * clear it.
 *
 * A failure cannot undo the save, thus a thrown error becomes Failed: else the
 * user would save the change again.
 */
const syncDiscordAfterUpdate = async (
  context: ApplicationContext,
  eventId: string,
  {
    changesContent,
    restrictsVisibility,
  }: {
    readonly changesContent: boolean;
    readonly restrictsVisibility: boolean;
  },
): Promise<UpdateEventDiscordResult> => {
  try {
    const sync = changesContent
      ? await syncEventDiscordPublication(context, eventId)
      : null;

    const staysVisibleOnDiscord =
      restrictsVisibility &&
      (
        await context.prisma.event.findUnique({
          where: { id: eventId },
          select: { discordPublishedId: true },
        })
      )?.discordPublishedId != null;

    return { sync, staysVisibleOnDiscord };
  } catch (error) {
    context.log.error("Failed to carry an event change over to Discord", {
      eventId,
      error,
    });
    return {
      sync: { outcome: DiscordSyncOutcome.Failed },
      staysVisibleOnDiscord: false,
    };
  }
};
