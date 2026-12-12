import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { defineNotification } from "../notificationDefinition.js";

const penaltyEntryTriggerSchema = z.object({ penaltyEntryId: z.cuid() });

const penaltyEntryPayloadSchema = z.object({
  points: z.number(),
  reason: z.nullable(z.string()),
});

const describePenaltyEntry = ({
  points,
  reason,
}: z.output<typeof penaltyEntryPayloadSchema>) =>
  reason ? `${points} Strafpunkte für ${reason}` : `${points} Strafpunkte`;

export const penaltyEntryCreatedNotification = defineNotification({
  appId: AppId.PenaltyPoints,
  setting: { title: "Neuer Eintrag" },
  trigger: penaltyEntryTriggerSchema,
  payload: { version: 1, schema: penaltyEntryPayloadSchema },
  text: ({ points, reason }) => ({
    title: "Strafpunkte erhalten",
    body: reason
      ? `Du hast ${points} Strafpunkte erhalten für ${reason}`
      : `Du hast ${points} Strafpunkte erhalten`,
  }),
  link: () => null,
});

export const penaltyEntryExpiredNotification = defineNotification({
  appId: AppId.PenaltyPoints,
  setting: {
    title: "Eintrag abgelaufen",
    description: "Wenn ein Eintrag abläuft",
  },
  trigger: penaltyEntryTriggerSchema,
  payload: { version: 1, schema: penaltyEntryPayloadSchema },
  text: (payload) => ({
    title: "Strafpunkte verfallen",
    body: `${describePenaltyEntry(payload)} sind verfallen.`,
  }),
  link: () => null,
});

export const penaltyEntryDeletedNotification = defineNotification({
  appId: AppId.PenaltyPoints,
  setting: {
    title: "Eintrag gelöscht",
    description: "Wenn ein gültiger Eintrag gelöscht wird",
  },
  trigger: penaltyEntryTriggerSchema,
  payload: { version: 1, schema: penaltyEntryPayloadSchema },
  text: (payload) => ({
    title: "Strafpunkte gelöscht",
    body: `${describePenaltyEntry(payload)} wurden gelöscht.`,
  }),
  link: () => null,
});
