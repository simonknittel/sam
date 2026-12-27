import type { ReadMarker } from "@sam-monorepo/database/client";
import {
  NotificationKind,
  ReadMarkerSubject,
  type OnSiteNotificationPayload,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import {
  countNewChangelogEntries,
  findNewChangelogEntryKeys,
  findReadableChangelogEntryKeys,
} from "../changelog/changelogReadMarkers.js";
import type { ApplicationContext } from "../context.js";
import { buildVisibleEventsWhere } from "../events/eventMembership.js";
import { findNewEventIds, getOpenEventsWhere } from "../events/openEvents.js";
import { findNewTaskIds } from "../tasks/findNewTaskIds.js";
import { getOpenTasksWhere, getVisibleTasksWhere } from "../tasks/taskWhere.js";
import { buildUnreadWhere } from "./unreadWhere.js";

/** The keys of the payload of the notification type which hold a string */
type StringPayloadKey<Type extends NotificationKind> = {
  [
    Key in keyof OnSiteNotificationPayload<Type>
  ]: OnSiteNotificationPayload<Type>[Key] extends string ? Key : never;
}[keyof OnSiteNotificationPayload<Type>] &
  string;

interface ReadMarkerAnnouncement {
  readonly notificationType: NotificationKind;
  /** The key of the payload which holds the id of the item */
  readonly subjectIdKey: string;
}

/** The type checks that the payload of the notification type has the key */
const announcedBy = <Type extends NotificationKind>(
  notificationType: Type,
  subjectIdKey: StringPayloadKey<Type>,
): ReadMarkerAnnouncement => ({ notificationType, subjectIdKey });

type ReadMarkerSubjectColumn = keyof Pick<
  ReadMarker,
  "taskId" | "eventId" | "changelogEntryKey"
>;

interface ReadMarkerSubjectRule {
  readonly canReadSubject: (actor: Actor) => boolean;
  readonly markerColumn: ReadMarkerSubjectColumn;
  readonly findReadableIds: (
    context: ApplicationContext,
    actor: Actor,
    subjectIds: readonly string[],
  ) => Promise<string[]>;
  /**
   * The visibility is not checked again: the ids come from queries which
   * already applied it
   */
  readonly findNewIds: (
    context: ApplicationContext,
    actor: Actor,
    subjectIds: readonly string[],
  ) => Promise<string[]>;
  readonly countNew: (
    context: ApplicationContext,
    actor: Actor,
  ) => Promise<number>;
  /** The notification which announces a new item */
  readonly announcement: ReadMarkerAnnouncement;
}

/**
 * Everything the generic read markers need to know about a subject type.
 * Tasks and events are new when they are "open" in the sense of their subject
 * and match `UnreadWhere`. Changelog entries are new when they are tracked,
 * readable for the actor, from the confirmation day of the actor on, and
 * without a marker.
 *
 * To add a subject type:
 * 1. In the database: see the comment of the `ReadMarker` model.
 * 2. Add a value to the `ReadMarkerSubject` enum of the domain package.
 * 3. For a database row: add its start of the tracking to
 *    `READ_MARKER_TRACKED_SINCE` in `unreadWhere.ts`. The subject model must
 *    have `createdAt`, `createdById` and the relation `readMarkers`, thus
 *    `UnreadWhere` fits it.
 * 4. Add a rule here, with the notification that announces a new item. Add a
 *    badge source of the subject type to its app in `INTEGRATED_APPS` of the
 *    app; subjects of one app share its dot badge, and the counts add up.
 * 5. In the lists: get the new items of each page with `getNewIds()` of the
 *    app, and show them with `useMarkAsRead()`, `<UnreadEdge>` and
 *    `<NewMarkerButton>`.
 * 6. On the details: add `<MarkAsReadOnMount>`.
 */
export const READ_MARKER_SUBJECT_RULES: Record<
  ReadMarkerSubject,
  ReadMarkerSubjectRule
> = {
  [ReadMarkerSubject.Task]: {
    canReadSubject: (actor) => actor.authorize("task", "read"),
    markerColumn: "taskId",
    findReadableIds: async (context, actor, subjectIds) => {
      const tasks = await context.prisma.task.findMany({
        where: {
          AND: [{ id: { in: [...subjectIds] } }, getVisibleTasksWhere(actor)],
          deletedAt: null,
        },
        select: { id: true },
      });

      return tasks.map((task) => task.id);
    },
    findNewIds: async (context, actor, subjectIds) => {
      const unreadWhere = buildUnreadWhere(actor, ReadMarkerSubject.Task);
      if (!unreadWhere) return [];

      return findNewTaskIds(
        context.prisma,
        subjectIds,
        unreadWhere,
        context.now(),
      );
    },
    countNew: async (context, actor) => {
      const unreadWhere = buildUnreadWhere(actor, ReadMarkerSubject.Task);
      if (!unreadWhere) return 0;

      return context.prisma.task.count({
        where: {
          AND: [
            getVisibleTasksWhere(actor),
            getOpenTasksWhere(context.now()),
            unreadWhere,
          ],
        },
      });
    },
    announcement: announcedBy(NotificationKind.TaskCreated, "taskId"),
  },

  [ReadMarkerSubject.Event]: {
    canReadSubject: (actor) => actor.authorize("event", "read"),
    markerColumn: "eventId",
    findReadableIds: async (context, actor, subjectIds) => {
      const events = await context.prisma.event.findMany({
        where: {
          AND: [
            { id: { in: [...subjectIds] } },
            buildVisibleEventsWhere(actor),
          ],
        },
        select: { id: true },
      });

      return events.map((event) => event.id);
    },
    findNewIds: async (context, actor, subjectIds) => {
      const unreadWhere = buildUnreadWhere(actor, ReadMarkerSubject.Event);
      if (!unreadWhere) return [];

      return findNewEventIds(
        context.prisma,
        subjectIds,
        unreadWhere,
        context.now(),
      );
    },
    countNew: async (context, actor) => {
      const unreadWhere = buildUnreadWhere(actor, ReadMarkerSubject.Event);
      if (!unreadWhere) return 0;

      return context.prisma.event.count({
        where: {
          AND: [
            buildVisibleEventsWhere(actor),
            getOpenEventsWhere(context.now()),
            unreadWhere,
          ],
        },
      });
    },
    announcement: announcedBy(NotificationKind.EventCreated, "eventId"),
  },

  [ReadMarkerSubject.ChangelogEntry]: {
    // Each citizen can read the changelog; the app redacts restricted entries
    canReadSubject: () => true,
    markerColumn: "changelogEntryKey",
    findReadableIds: async (context, actor, subjectIds) =>
      findReadableChangelogEntryKeys(context, actor, subjectIds),
    findNewIds: findNewChangelogEntryKeys,
    countNew: countNewChangelogEntries,
    announcement: announcedBy(
      NotificationKind.ChangelogEntryPublished,
      "changelogEntryKey",
    ),
  },
};
