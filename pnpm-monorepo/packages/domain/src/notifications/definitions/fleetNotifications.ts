import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { defineNotification } from "../notificationDefinition.js";

/**
 * After a long time without a change, it is likely that the ships of the
 * citizen in the game and in the SAM are different.
 */
export const FLEET_UPDATE_REMINDER_UNCHANGED_MONTHS = 4;

export const MY_SHIPS_PATH = "/app/fleet/my-ships";

export const fleetUpdateReminderNotification = defineNotification({
  appId: AppId.Fleet,
  setting: {
    title: "Erinnerung",
    description: `Beim ersten Besuch, nachdem du deine Schiffe mindestens ${FLEET_UPDATE_REMINDER_UNCHANGED_MONTHS} Monate nicht geändert hast`,
  },
  trigger: z.object({ citizenId: z.cuid() }),
  payload: { version: 1, schema: z.object({}) },
  text: () => ({
    title: "Ist deine Flotte noch aktuell?",
    body: `Du hast deine Schiffe seit mindestens ${FLEET_UPDATE_REMINDER_UNCHANGED_MONTHS} Monaten nicht geändert. Prüfe sie unter „Meine Schiffe“.`,
  }),
  link: () => MY_SHIPS_PATH,
});
