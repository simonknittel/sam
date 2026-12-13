import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { defineNotification } from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";

const roleAssignmentTriggerSchema = z.object({
  citizenId: z.cuid(),
  roleId: z.cuid(),
});

export const CAREER_NOTIFICATIONS = {
  [NotificationKind.RoleAdded]: defineNotification({
    appId: AppId.Career,
    setting: {
      title: "Zuweisung",
      description: "Wenn mir eine Rolle zugewiesen wird",
    },
    trigger: roleAssignmentTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({ roleId: z.string(), roleName: z.string() }),
    },
    text: ({ roleName }) => ({
      title: "Neue Rolle",
      body: `Dir wurde eine neue Rolle zugewiesen: ${roleName}`,
    }),
    link: () => null,
  }),

  [NotificationKind.RoleLevelIncreased]: defineNotification({
    appId: AppId.Career,
    setting: {
      title: "Neues Level",
      description: "Wenn mein Level in einer Rolle steigt",
    },
    trigger: roleAssignmentTriggerSchema,
    payload: {
      version: 1,
      schema: z.object({
        roleId: z.string(),
        roleName: z.string(),
        level: z.number(),
        maxLevel: z.number(),
      }),
    },
    text: ({ roleName, level, maxLevel }) => ({
      title: "Neues Level",
      body: `${roleName}: ${level} von ${maxLevel} Level erreicht`,
    }),
    link: () => null,
  }),
};
