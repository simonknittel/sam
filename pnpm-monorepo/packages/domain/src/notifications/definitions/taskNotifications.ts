import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import {
  defineNotification,
  MAXIMUM_TRIGGER_ITEM_COUNT,
} from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";
import { formatDateTime, UNKNOWN_CITIZEN } from "./notificationTextFormat.js";

const taskTriggerSchema = z.object({ taskId: z.cuid() });

const taskPayloadSchema = z.object({
  taskId: z.string(),
  taskTitle: z.string(),
});

const taskLink = ({ taskId }: { readonly taskId: string }) =>
  `/app/tasks/${taskId}`;

export const TASK_NOTIFICATIONS = {
  /**
   * The trigger also notifies the assignees of a new task that is not public,
   * with `task_assignment_updated`
   */
  [NotificationKind.TaskCreated]: defineNotification({
    appId: AppId.Tasks,
    setting: {
      title: "Neuer Task",
      description: "Wenn ein neuer Task erstellt wird, den ich annehmen kann",
    },
    trigger: z.object({
      taskIds: z.array(z.cuid()).check(z.maxLength(MAXIMUM_TRIGGER_ITEM_COUNT)),
    }),
    payload: { version: 1, schema: taskPayloadSchema },
    text: ({ taskTitle }) => ({ title: "Neuer Task", body: taskTitle }),
    link: taskLink,
  }),

  [NotificationKind.TaskAssignmentUpdated]: defineNotification({
    appId: AppId.Tasks,
    setting: {
      title: "Zuweisung",
      description: "Wenn mir ein Task zugewiesen wird",
    },
    trigger: taskTriggerSchema,
    payload: { version: 1, schema: taskPayloadSchema },
    text: ({ taskTitle }) => ({
      title: "Neuer Task",
      body: `Dir wurde ein Task zugewiesen: ${taskTitle}`,
    }),
    link: taskLink,
  }),

  [NotificationKind.TaskAccepted]: defineNotification({
    appId: AppId.Tasks,
    setting: {
      title: "Annahme",
      description:
        "Nur als Besitzer oder Manager eines Tasks. Wenn jemand den Task annimmt.",
    },
    trigger: z.object({ taskId: z.cuid(), citizenId: z.cuid() }),
    payload: {
      version: 1,
      schema: z.object({
        taskId: z.string(),
        taskTitle: z.string(),
        citizenHandle: z.nullable(z.string()),
      }),
    },
    text: ({ taskTitle, citizenHandle }) => ({
      title: "Task angenommen",
      body: `${citizenHandle ?? UNKNOWN_CITIZEN} hat "${taskTitle}" angenommen`,
    }),
    link: taskLink,
  }),

  /**
   * The reminder goes out one day before the task expires (see the reminder
   * registry of the application package), thus it is obsolete after one day
   */
  [NotificationKind.TaskDeadlineReminder]: defineNotification({
    appId: AppId.Tasks,
    setting: {
      title: "Ablauf",
      description: "Nur bei eigener Zuweisung. 24 Stunden vor dem Ablauf.",
    },
    trigger: taskTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({
        taskId: z.string(),
        taskTitle: z.string(),
        expiresAt: z.iso.datetime(),
      }),
    },
    text: ({ taskTitle, expiresAt }) => ({
      title: `Task läuft am ${formatDateTime(expiresAt)} ab`,
      body: taskTitle,
    }),
    link: taskLink,
    pushExpiresAt: ({ expiresAt }) => new Date(expiresAt),
    relevanceMinutes: 24 * 60,
  }),

  /**
   * The progress fields are optional: the rows of the time before the
   * completions do not have them
   */
  [NotificationKind.TaskCompleted]: defineNotification({
    appId: AppId.Tasks,
    setting: {
      title: "Abschluss",
      description:
        "Nur als Besitzer oder Manager eines Tasks. Wenn jemand anderes den Task abschließt.",
    },
    trigger: z.object({
      taskId: z.cuid(),
      // Optional for the triggers of the release before the completions
      taskCompletionId: z.optional(z.cuid()),
    }),
    payload: {
      version: 1,
      schema: z.object({
        taskId: z.string(),
        taskTitle: z.string(),
        citizenHandle: z.nullable(z.string()),
        completionCount: z.optional(z.number()),
        repeatable: z.optional(z.number()),
      }),
    },
    text: ({ taskTitle, citizenHandle, completionCount, repeatable }) => {
      const citizen = citizenHandle ?? UNKNOWN_CITIZEN;

      if (
        completionCount === undefined ||
        repeatable === undefined ||
        repeatable <= 1
      )
        return {
          title: "Task abgeschlossen",
          body: `${citizen} hat "${taskTitle}" abgeschlossen`,
        };

      return {
        title: `Task erfüllt (${completionCount} von ${repeatable})`,
        body: `${citizen} hat eine Erfüllung von "${taskTitle}" bestätigt`,
      };
    },
    link: taskLink,
  }),

  [NotificationKind.TaskCancelled]: defineNotification({
    appId: AppId.Tasks,
    setting: { title: "Abbruch", description: "Nur bei eigener Zuweisung" },
    trigger: taskTriggerSchema,
    payload: { version: 1, schema: taskPayloadSchema },
    text: ({ taskTitle }) => ({ title: "Task abgebrochen", body: taskTitle }),
    link: taskLink,
  }),

  [NotificationKind.TaskDeleted]: defineNotification({
    appId: AppId.Tasks,
    setting: { title: "Löschung", description: "Nur bei eigener Zuweisung" },
    trigger: taskTriggerSchema,
    payload: { version: 1, schema: z.object({ taskTitle: z.string() }) },
    text: ({ taskTitle }) => ({ title: "Task gelöscht", body: taskTitle }),
    link: () => null,
  }),
};
