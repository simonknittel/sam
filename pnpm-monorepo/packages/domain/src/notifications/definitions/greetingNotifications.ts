import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import {
  defineNotification,
  NotificationGreeting,
} from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";

/** The notification center shows it for a stored row with an empty payload */
export const BIRTHDAY_FALLBACK_WORDING = {
  title: "Alles Gute zum Geburtstag!",
  body: "Wir wünschen dir einen schönen Tag.",
} as const;

/** Room for a wording well above the length of the drafted ones */
export const GREETING_TITLE_MAX_LENGTH = 100;
export const GREETING_BODY_MAX_LENGTH = 200;

const greetingTitleSchema = z
  .string()
  .check(z.maxLength(GREETING_TITLE_MAX_LENGTH));

const greetingBodySchema = z
  .string()
  .check(z.maxLength(GREETING_BODY_MAX_LENGTH));

/** Opens the "Erste Schritte" popover of the dashboard */
export const ONBOARDING_POPOVER_SEARCH_PARAM = "erste-schritte";

export const ONBOARDING_POPOVER_PATH = `/app/dashboard?${ONBOARDING_POPOVER_SEARCH_PARAM}=1`;

export const GREETING_NOTIFICATIONS = {
  /**
   * The payload carries the wording which the greeting picked, so that the
   * on-site row shows the same text as the web push notification.
   *
   * Some stored rows do not have the two fields. The notification center then
   * shows `BIRTHDAY_FALLBACK_WORDING`.
   *
   * The citizen switches the greeting on and off in the settings of Spynet.
   */
  [NotificationKind.Birthday]: defineNotification({
    appId: AppId.Spynet,
    setting: {
      title: "Geburtstag",
      description:
        "Ein Gruß an deinem Geburtstag. Nur wenn du den Geburtstag in deinem Profil angegeben hast.",
    },
    trigger: z.object({ citizenId: z.cuid() }),
    payload: {
      version: 1,
      schema: z.object({
        title: z.optional(greetingTitleSchema),
        body: z.optional(greetingBodySchema),
      }),
    },
    text: ({ title, body }) => ({
      title: title ?? BIRTHDAY_FALLBACK_WORDING.title,
      body: body ?? BIRTHDAY_FALLBACK_WORDING.body,
    }),
    link: () => null,
    greeting: NotificationGreeting.Birthday,
  }),

  [NotificationKind.NewYear]: defineNotification({
    appId: AppId.Spynet,
    setting: { title: "Neujahr", description: "Ein Gruß zum Jahreswechsel." },
    trigger: z.object({
      citizenId: z.cuid(),
      /**
       * The calendar year the citizen just entered in their own time zone. Four
       * digits, which is what the wordings are written and measured against —
       * see their unit test.
       */
      year: z.int().check(z.positive(), z.maximum(9999)),
    }),
    payload: {
      version: 1,
      schema: z.object({
        title: greetingTitleSchema,
        body: greetingBodySchema,
      }),
    },
    text: ({ title, body }) => ({ title, body }),
    link: () => null,
    greeting: NotificationGreeting.NewYear,
  }),

  /**
   * The welcome arrives only once, thus a citizen cannot switch it off before it
   * arrives. Its target is the "Erste Schritte" popover.
   */
  [NotificationKind.Welcome]: defineNotification({
    appId: null,
    setting: null,
    trigger: z.object({ citizenId: z.cuid() }),
    payload: {
      version: 1,
      schema: z.object({
        title: greetingTitleSchema,
        body: greetingBodySchema,
      }),
    },
    text: ({ title, body }) => ({ title, body }),
    link: () => ONBOARDING_POPOVER_PATH,
    greeting: NotificationGreeting.Welcome,
  }),
};
