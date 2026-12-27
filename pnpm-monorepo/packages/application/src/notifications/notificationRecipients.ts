import {
  NotificationKind,
  type NotificationTriggerPayload,
  type OnSiteNotificationPayload,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import type { OnSiteNotificationDraft } from "./delivery/onSiteNotificationStore.js";
import {
  pickBirthdayWording,
  pickNewYearWording,
  pickWelcomeWording,
} from "./greetings/greetingWordings.js";
import { findChangelogEntryPublishedRecipients } from "./recipients/changelogEntryPublished.js";
import { findEventApplicationRecipients } from "./recipients/eventApplicationCreated.js";
import {
  findEventBriefingAudienceRecipients,
  findEventBriefingUpdatedRecipients,
} from "./recipients/eventBriefingAudience.js";
import { findEventCitizenRecipient } from "./recipients/eventCitizen.js";
import { findEventCreatedRecipients } from "./recipients/eventCreated.js";
import { findEventInvitationRecipient } from "./recipients/eventInvitationCreated.js";
import {
  findEventLineupEnabledRecipients,
  findEventPositionAssignedRecipient,
  findEventPositionUnassignedRecipient,
  findEventPositionVacatedRecipients,
} from "./recipients/eventLineup.js";
import { findEventOrganizerRecipients } from "./recipients/eventOrganizers.js";
import {
  findEventDeletedRecipients,
  findEventParticipantRecipients,
} from "./recipients/eventParticipants.js";
import { findEventPositionApplicationRecipients } from "./recipients/eventPositionApplicationCreated.js";
import { findFleetUpdateReminderRecipient } from "./recipients/fleetUpdateReminder.js";
import { findGreetingRecipient } from "./recipients/greetingRecipients.js";
import { findManualNotificationRecipients } from "./recipients/manualNotificationCreated.js";
import {
  findPenaltyEntryExpiredRecipient,
  findPenaltyEntryRecipient,
} from "./recipients/penaltyEntry.js";
import {
  findPayoutDisbursedRecipients,
  findPayoutReminderRecipients,
  findPayoutStartedRecipients,
} from "./recipients/profitDistributionPayout.js";
import type { Recipient } from "./recipients/recipient.js";
import { findRoleAddedRecipient } from "./recipients/roleAdded.js";
import { findRoleLevelIncreasedRecipient } from "./recipients/roleLevelIncreased.js";
import { findSilcTransactionRecipients } from "./recipients/silcTransactionsCreated.js";
import { findTaskAcceptedRecipients } from "./recipients/taskAccepted.js";
import { findTaskAssignmentRecipients } from "./recipients/taskAssignmentUpdated.js";
import { findTaskCancelledRecipients } from "./recipients/taskCancelled.js";
import { findTaskCompletedRecipients } from "./recipients/taskCompleted.js";
import {
  findTaskCreatedRecipients,
  TaskCreatedRecipientKind,
} from "./recipients/taskCreated.js";
import { findTaskDeadlineReminderRecipients } from "./recipients/taskDeadlineReminder.js";
import { findTaskDeletedRecipients } from "./recipients/taskDeleted.js";
import { findWikiCitizenMentionedRecipient } from "./recipients/wikiCitizenMentioned.js";
import { findWikiPageReportedRecipients } from "./recipients/wikiPageReported.js";

/**
 * Gives the notifications of a trigger: the recipients with the payload of the
 * on-site notification. A trigger usually gives notifications of its own kind.
 */
type NotificationRecipientsFunction<Kind extends NotificationKind> = (
  context: ApplicationContext,
  trigger: NotificationTriggerPayload<Kind>,
) => Promise<OnSiteNotificationDraft[]>;

const toDraft = <Kind extends NotificationKind>(
  kind: Kind,
  recipient: Recipient,
  payload: OnSiteNotificationPayload<Kind>,
) =>
  ({
    receiverId: recipient.citizenId,
    notificationType: kind,
    payload,
  }) as OnSiteNotificationDraft;

/**
 * The same payload for each recipient. A null result (the subject does not
 * exist) gives no notifications.
 */
const toDrafts = <
  Kind extends NotificationKind,
  Result extends { readonly recipients: readonly Recipient[] },
>(
  kind: Kind,
  result: Result | null,
  getPayload: (found: Result) => OnSiteNotificationPayload<Kind>,
): OnSiteNotificationDraft[] => {
  if (!result) return [];

  const payload = getPayload(result);
  return result.recipients.map((recipient) =>
    toDraft(kind, recipient, payload),
  );
};

/** For a rule of at most one recipient */
const toDraftsOfRecipient = <Kind extends NotificationKind>(
  kind: Kind,
  recipient: Recipient | null,
  payload: OnSiteNotificationPayload<Kind>,
): OnSiteNotificationDraft[] =>
  recipient ? [toDraft(kind, recipient, payload)] : [];

/** The recipient rules are in `recipients/`. The router calls them. */
export const NOTIFICATION_RECIPIENTS: {
  readonly [Kind in NotificationKind]: NotificationRecipientsFunction<Kind>;
} = {
  [NotificationKind.EventCreated]: async (context, trigger) => {
    const result = await findEventCreatedRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });

    return toDrafts(NotificationKind.EventCreated, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
    }));
  },

  [NotificationKind.EventUpdated]: async (context, trigger) => {
    const result = await findEventParticipantRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });

    return toDrafts(NotificationKind.EventUpdated, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
    }));
  },

  [NotificationKind.EventRescheduled]: async (context, trigger) => {
    const result = await findEventParticipantRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });

    return toDrafts(NotificationKind.EventRescheduled, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
      startTime: found.event.startTime.toISOString(),
    }));
  },

  [NotificationKind.EventDeleted]: async (context, trigger) => {
    const result = await findEventDeletedRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });

    return toDrafts(NotificationKind.EventDeleted, result, (found) => ({
      eventName: found.event.name,
    }));
  },

  /** The payload names the positions of each recipient */
  [NotificationKind.EventLineupEnabled]: async (context, trigger) => {
    const result = await findEventLineupEnabledRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });
    if (!result) return [];

    return result.recipients.map((recipient) =>
      toDraft(NotificationKind.EventLineupEnabled, recipient, {
        eventId: result.event.id,
        eventName: result.event.name,
        ...(recipient.positionNames.length > 0
          ? { positionNames: recipient.positionNames }
          : {}),
      }),
    );
  },

  [NotificationKind.EventPositionAssigned]: async (context, trigger) => {
    const result = await findEventPositionAssignedRecipient(context, trigger);

    return toDrafts(
      NotificationKind.EventPositionAssigned,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        positionName: found.positionName,
      }),
    );
  },

  [NotificationKind.EventPositionUnassigned]: async (context, trigger) => {
    const result = await findEventPositionUnassignedRecipient(context, {
      eventId: trigger.eventId,
      citizenId: trigger.citizenId,
      positionId: trigger.positionId,
    });

    return toDrafts(
      NotificationKind.EventPositionUnassigned,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        positionName: trigger.positionName,
      }),
    );
  },

  [NotificationKind.EventBriefingPublished]: async (context, trigger) => {
    const result = await findEventBriefingAudienceRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });

    return toDrafts(
      NotificationKind.EventBriefingPublished,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
      }),
    );
  },

  [NotificationKind.EventBriefingUpdated]: async (context, trigger) => {
    const result = await findEventBriefingUpdatedRecipients(context, {
      eventId: trigger.eventId,
      excludedCitizenId: trigger.actorCitizenId,
    });

    return toDrafts(NotificationKind.EventBriefingUpdated, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
    }));
  },

  [NotificationKind.EventMorningReminder]: async (context, trigger) => {
    const result = await findEventParticipantRecipients(context, {
      eventId: trigger.eventId,
    });

    return toDrafts(NotificationKind.EventMorningReminder, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
      startTime: found.event.startTime.toISOString(),
    }));
  },

  [NotificationKind.EventStarting]: async (context, trigger) => {
    const result = await findEventParticipantRecipients(context, {
      eventId: trigger.eventId,
    });

    return toDrafts(NotificationKind.EventStarting, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
      startTime: found.event.startTime.toISOString(),
    }));
  },

  [NotificationKind.EventParticipationAdded]: async (context, trigger) => {
    const result = await findEventCitizenRecipient(context, trigger);

    return toDrafts(
      NotificationKind.EventParticipationAdded,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
      }),
    );
  },

  [NotificationKind.EventParticipationRemoved]: async (context, trigger) => {
    const result = await findEventCitizenRecipient(context, {
      eventId: trigger.eventId,
      citizenId: trigger.citizenId,
    });

    return toDrafts(
      NotificationKind.EventParticipationRemoved,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        reason: trigger.reason,
      }),
    );
  },

  [NotificationKind.EventInvitationCreated]: async (context, trigger) => {
    const result = await findEventInvitationRecipient(context, trigger);

    return toDrafts(
      NotificationKind.EventInvitationCreated,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        invitationId: found.invitation.id,
        invitedByHandle: found.invitation.invitedByHandle,
        message: found.invitation.message,
      }),
    );
  },

  [NotificationKind.EventApplicationAnswered]: async (context, trigger) => {
    const result = await findEventCitizenRecipient(context, {
      eventId: trigger.eventId,
      citizenId: trigger.citizenId,
    });

    return toDrafts(
      NotificationKind.EventApplicationAnswered,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        answer: trigger.answer,
        reason: trigger.reason,
      }),
    );
  },

  [NotificationKind.EventManagerAdded]: async (context, trigger) => {
    const result = await findEventCitizenRecipient(context, trigger);

    return toDrafts(NotificationKind.EventManagerAdded, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
    }));
  },

  [NotificationKind.EventParticipationChanged]: async (context, trigger) => {
    const result = await findEventOrganizerRecipients(context, {
      eventId: trigger.eventId,
      citizenId: trigger.citizenId,
    });

    return toDrafts(
      NotificationKind.EventParticipationChanged,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        citizenHandle: found.citizen.handle,
        change: trigger.change,
      }),
    );
  },

  [NotificationKind.EventPositionVacated]: async (context, trigger) => {
    const result = await findEventPositionVacatedRecipients(context, {
      eventId: trigger.eventId,
      citizenId: trigger.citizenId,
    });

    return toDrafts(NotificationKind.EventPositionVacated, result, (found) => ({
      eventId: found.event.id,
      eventName: found.event.name,
      citizenHandle: found.citizen.handle,
      positionNames: trigger.positionNames,
    }));
  },

  [NotificationKind.EventPositionApplicationCreated]: async (
    context,
    trigger,
  ) => {
    const result = await findEventPositionApplicationRecipients(
      context,
      trigger,
    );

    return toDrafts(
      NotificationKind.EventPositionApplicationCreated,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        positionName: found.position.name,
        citizenHandle: found.citizen.handle,
      }),
    );
  },

  [NotificationKind.EventInvitationAnswered]: async (context, trigger) => {
    const result = await findEventOrganizerRecipients(context, {
      eventId: trigger.eventId,
      citizenId: trigger.citizenId,
    });

    return toDrafts(
      NotificationKind.EventInvitationAnswered,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        citizenHandle: found.citizen.handle,
        answer: trigger.answer,
        comment: trigger.comment,
      }),
    );
  },

  [NotificationKind.EventApplicationCreated]: async (context, trigger) => {
    const result = await findEventApplicationRecipients(context, trigger);

    return toDrafts(
      NotificationKind.EventApplicationCreated,
      result,
      (found) => ({
        eventId: found.event.id,
        eventName: found.event.name,
        citizenHandle: found.citizen.handle,
        comment: found.application.comment,
      }),
    );
  },

  [NotificationKind.FleetUpdateReminder]: async (context, trigger) =>
    toDraftsOfRecipient(
      NotificationKind.FleetUpdateReminder,
      await findFleetUpdateReminderRecipient(context, trigger),
      {},
    ),

  [NotificationKind.RoleAdded]: async (context, trigger) => {
    const result = await findRoleAddedRecipient(context, trigger);

    return toDrafts(NotificationKind.RoleAdded, result, (found) => ({
      roleId: found.role.id,
      roleName: found.role.name,
    }));
  },

  [NotificationKind.RoleLevelIncreased]: async (context, trigger) => {
    const result = await findRoleLevelIncreasedRecipient(context, trigger);

    return toDrafts(NotificationKind.RoleLevelIncreased, result, (found) => ({
      roleId: found.role.id,
      roleName: found.role.name,
      level: found.level,
      maxLevel: found.role.maxLevel,
    }));
  },

  [NotificationKind.ManualNotification]: async (context, trigger) => {
    const result = await findManualNotificationRecipients(context, trigger);

    return toDrafts(NotificationKind.ManualNotification, result, (found) => ({
      title: found.notification.title,
      body: found.notification.body,
    }));
  },

  /** One notification for each transaction */
  [NotificationKind.SilcTransactionCreated]: async (context, trigger) => {
    const recipients = await findSilcTransactionRecipients(context, trigger);

    return recipients.map((recipient) =>
      toDraft(NotificationKind.SilcTransactionCreated, recipient, {
        transactionId: recipient.transactionId,
        value: recipient.value,
        description: recipient.description,
      }),
    );
  },

  [NotificationKind.SincomePayoutStarted]: async (context, trigger) => {
    const result = await findPayoutStartedRecipients(context, trigger);

    return toDrafts(NotificationKind.SincomePayoutStarted, result, (found) => ({
      cycleId: found.cycle.id,
      cycleTitle: found.cycle.title,
    }));
  },

  [NotificationKind.SincomePayoutReminder]: async (context, trigger) => {
    const result = await findPayoutReminderRecipients(context, trigger);

    return toDrafts(
      NotificationKind.SincomePayoutReminder,
      result,
      (found) => ({
        cycleId: found.cycle.id,
        cycleTitle: found.cycle.title,
        payoutEndsAt: found.cycle.payoutEndsAt.toISOString(),
      }),
    );
  },

  /** The payload holds the amount of each recipient */
  [NotificationKind.SincomePayoutDisbursed]: async (context, trigger) => {
    const result = await findPayoutDisbursedRecipients(context, trigger);
    if (!result) return [];

    return result.recipients.map((recipient) =>
      toDraft(NotificationKind.SincomePayoutDisbursed, recipient, {
        cycleId: result.cycle.id,
        cycleTitle: result.cycle.title,
        auecAmount: recipient.auecAmount,
      }),
    );
  },

  [NotificationKind.Birthday]: async (context, trigger) =>
    toDraftsOfRecipient(
      NotificationKind.Birthday,
      await findGreetingRecipient(context, { citizenId: trigger.citizenId }),
      pickBirthdayWording(),
    ),

  [NotificationKind.NewYear]: async (context, trigger) =>
    toDraftsOfRecipient(
      NotificationKind.NewYear,
      await findGreetingRecipient(context, { citizenId: trigger.citizenId }),
      pickNewYearWording(trigger.year),
    ),

  [NotificationKind.PenaltyEntryCreated]: async (context, trigger) => {
    const result = await findPenaltyEntryRecipient(context, trigger);

    return toDrafts(
      NotificationKind.PenaltyEntryCreated,
      result,
      (found) => found.penaltyEntry,
    );
  },

  [NotificationKind.PenaltyEntryExpired]: async (context, trigger) => {
    const result = await findPenaltyEntryExpiredRecipient(context, trigger);

    return toDrafts(
      NotificationKind.PenaltyEntryExpired,
      result,
      (found) => found.penaltyEntry,
    );
  },

  [NotificationKind.PenaltyEntryDeleted]: async (context, trigger) => {
    const result = await findPenaltyEntryRecipient(context, trigger);

    return toDrafts(
      NotificationKind.PenaltyEntryDeleted,
      result,
      (found) => found.penaltyEntry,
    );
  },

  /**
   * A public task notifies the citizens who can take it on. A task with
   * assignees notifies the assignees with `task_assignment_updated`.
   */
  [NotificationKind.TaskCreated]: async (context, trigger) => {
    const groups = await findTaskCreatedRecipients(context, trigger);

    return groups.flatMap(({ task, kind, recipients }) => {
      const payload = { taskId: task.id, taskTitle: task.title };

      switch (kind) {
        case TaskCreatedRecipientKind.PublicTask:
          return recipients.map((recipient) =>
            toDraft(NotificationKind.TaskCreated, recipient, payload),
          );

        case TaskCreatedRecipientKind.Assignee:
          return recipients.map((recipient) =>
            toDraft(NotificationKind.TaskAssignmentUpdated, recipient, payload),
          );

        default:
          throw new Error(`Unknown recipient kind: ${kind satisfies never}`);
      }
    });
  },

  [NotificationKind.TaskAssignmentUpdated]: async (context, trigger) => {
    const result = await findTaskAssignmentRecipients(context, trigger);

    return toDrafts(
      NotificationKind.TaskAssignmentUpdated,
      result,
      (found) => ({
        taskId: found.task.id,
        taskTitle: found.task.title,
      }),
    );
  },

  [NotificationKind.TaskAccepted]: async (context, trigger) => {
    const result = await findTaskAcceptedRecipients(context, trigger);

    return toDrafts(NotificationKind.TaskAccepted, result, (found) => ({
      taskId: found.task.id,
      taskTitle: found.task.title,
      citizenHandle: found.citizenHandle,
    }));
  },

  [NotificationKind.TaskDeadlineReminder]: async (context, trigger) => {
    const result = await findTaskDeadlineReminderRecipients(context, trigger);

    return toDrafts(NotificationKind.TaskDeadlineReminder, result, (found) => ({
      taskId: found.task.id,
      taskTitle: found.task.title,
      expiresAt: found.task.expiresAt.toISOString(),
    }));
  },

  [NotificationKind.TaskCompleted]: async (context, trigger) => {
    const result = await findTaskCompletedRecipients(context, {
      taskId: trigger.taskId,
      taskCompletionId: trigger.taskCompletionId,
    });

    return toDrafts(NotificationKind.TaskCompleted, result, (found) => ({
      taskId: found.task.id,
      taskTitle: found.task.title,
      citizenHandle: found.citizenHandle,
      completionCount: found.completionCount,
      repeatable: found.repeatable,
    }));
  },

  [NotificationKind.TaskCancelled]: async (context, trigger) => {
    const result = await findTaskCancelledRecipients(context, trigger);

    return toDrafts(NotificationKind.TaskCancelled, result, (found) => ({
      taskId: found.task.id,
      taskTitle: found.task.title,
    }));
  },

  [NotificationKind.TaskDeleted]: async (context, trigger) => {
    const result = await findTaskDeletedRecipients(context, trigger);

    return toDrafts(NotificationKind.TaskDeleted, result, (found) => ({
      taskTitle: found.task.title,
    }));
  },

  [NotificationKind.WikiPageReported]: async (context, trigger) => {
    const result = await findWikiPageReportedRecipients(context, trigger);

    return toDrafts(NotificationKind.WikiPageReported, result, (found) => ({
      reportId: found.report.id,
      pageTitle: found.report.pageTitle,
      uploadFileName: found.report.uploadFileName,
      // The text shows this value, thus it holds the label of a deleted
      // citizen
      reportedByHandle: found.report.reportedByName,
    }));
  },

  [NotificationKind.WikiCitizenMentioned]: async (context, trigger) => {
    const result = await findWikiCitizenMentionedRecipient(context, trigger);

    return toDrafts(NotificationKind.WikiCitizenMentioned, result, (found) => ({
      pageId: found.mention.pageId,
      pageTitle: found.mention.pageTitle,
      // The text shows this value, thus it holds the label of a deleted
      // citizen
      mentionedByHandle: found.mention.mentionedByName,
      eventId: found.mention.eventId,
    }));
  },

  [NotificationKind.ChangelogEntryPublished]: async (context, trigger) =>
    toDrafts(
      NotificationKind.ChangelogEntryPublished,
      {
        recipients: await findChangelogEntryPublishedRecipients(
          context,
          trigger,
        ),
      },
      () => ({
        changelogEntryKey: trigger.changelogEntryKey,
        title: trigger.title,
        kind: trigger.kind,
        date: trigger.date,
      }),
    ),

  [NotificationKind.Welcome]: async (context, trigger) =>
    toDraftsOfRecipient(
      NotificationKind.Welcome,
      await findGreetingRecipient(context, { citizenId: trigger.citizenId }),
      pickWelcomeWording(),
    ),
};

export const findNotificationDrafts = <Kind extends NotificationKind>(
  context: ApplicationContext,
  kind: Kind,
  trigger: NotificationTriggerPayload<Kind>,
): Promise<OnSiteNotificationDraft[]> =>
  NOTIFICATION_RECIPIENTS[kind](context, trigger);
