import {
  NotificationKind,
  WEB_PUSH_CONFIRMATION_TRIGGER,
  type NotificationTrigger,
} from "@sam-monorepo/domain";

/**
 * The trigger types before the triggers used the notification kinds. The
 * Lambda functions deploy before the app (see docs/development/releasing.md), thus the app
 * of the previous release still sends them for a short time.
 *
 * @deprecated Remove this map in the release after the release that renamed
 * the triggers
 */
export const LEGACY_TRIGGER_TYPES: ReadonlyMap<
  string,
  NotificationTrigger["type"]
> = new Map<string, NotificationTrigger["type"]>([
  ["EventCreated", NotificationKind.EventCreated],
  ["EventUpdated", NotificationKind.EventUpdated],
  ["EventRescheduled", NotificationKind.EventRescheduled],
  ["EventDeleted", NotificationKind.EventDeleted],
  ["EventLineupEnabled", NotificationKind.EventLineupEnabled],
  ["EventPositionAssigned", NotificationKind.EventPositionAssigned],
  ["EventPositionUnassigned", NotificationKind.EventPositionUnassigned],
  ["EventBriefingPublished", NotificationKind.EventBriefingPublished],
  ["EventBriefingUpdated", NotificationKind.EventBriefingUpdated],
  ["EventMorningReminder", NotificationKind.EventMorningReminder],
  ["EventStarting", NotificationKind.EventStarting],
  ["EventParticipationAdded", NotificationKind.EventParticipationAdded],
  ["EventParticipationRemoved", NotificationKind.EventParticipationRemoved],
  ["EventInvitationCreated", NotificationKind.EventInvitationCreated],
  ["EventInvitationAnswered", NotificationKind.EventInvitationAnswered],
  ["EventApplicationCreated", NotificationKind.EventApplicationCreated],
  ["EventApplicationAnswered", NotificationKind.EventApplicationAnswered],
  ["EventManagerAdded", NotificationKind.EventManagerAdded],
  ["EventParticipationChanged", NotificationKind.EventParticipationChanged],
  ["EventPositionVacated", NotificationKind.EventPositionVacated],
  [
    "EventPositionApplicationCreated",
    NotificationKind.EventPositionApplicationCreated,
  ],
  ["TaskCreated", NotificationKind.TaskCreated],
  ["TaskAssignmentUpdated", NotificationKind.TaskAssignmentUpdated],
  ["TaskAccepted", NotificationKind.TaskAccepted],
  ["TaskDeadlineReminder", NotificationKind.TaskDeadlineReminder],
  ["TaskCompleted", NotificationKind.TaskCompleted],
  ["TaskCancelled", NotificationKind.TaskCancelled],
  ["TaskDeleted", NotificationKind.TaskDeleted],
  ["ProfitDistributionPayoutStarted", NotificationKind.SincomePayoutStarted],
  ["ProfitDistributionPayoutReminder", NotificationKind.SincomePayoutReminder],
  [
    "ProfitDistributionPayoutDisbursed",
    NotificationKind.SincomePayoutDisbursed,
  ],
  ["SilcTransactionsCreated", NotificationKind.SilcTransactionCreated],
  ["RoleAdded", NotificationKind.RoleAdded],
  ["RoleLevelIncreased", NotificationKind.RoleLevelIncreased],
  ["PenaltyEntryCreated", NotificationKind.PenaltyEntryCreated],
  ["PenaltyEntryExpired", NotificationKind.PenaltyEntryExpired],
  ["PenaltyEntryDeleted", NotificationKind.PenaltyEntryDeleted],
  ["WikiPageReported", NotificationKind.WikiPageReported],
  ["WikiCitizenMentioned", NotificationKind.WikiCitizenMentioned],
  ["BirthdayGreeting", NotificationKind.Birthday],
  ["NewYearGreeting", NotificationKind.NewYear],
  ["WelcomeGreeting", NotificationKind.Welcome],
  ["FleetUpdateReminder", NotificationKind.FleetUpdateReminder],
  ["ManualNotificationCreated", NotificationKind.ManualNotification],
  ["WebPushSubscribed", WEB_PUSH_CONFIRMATION_TRIGGER],
]);
