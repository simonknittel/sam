import * as z from "zod/mini";
import { AppId } from "../../apps/appId.js";
import { defineNotification } from "../notificationDefinition.js";
import { NotificationKind } from "../notificationKind.js";
import { UNKNOWN_CITIZEN } from "./notificationTextFormat.js";

export const WIKI_NOTIFICATIONS = {
  [NotificationKind.WikiPageReported]: defineNotification({
    appId: AppId.Wiki,
    setting: {
      title: "Neue Meldung",
      description:
        "Wenn eine Seite gemeldet wird. Nur für Wiki-Administratoren relevant.",
    },
    trigger: z.object({ reportId: z.cuid2() }),
    payload: {
      version: 1,
      schema: z.object({
        reportId: z.string(),
        pageTitle: z.string(),
        uploadFileName: z.nullable(z.string()),
        reportedByHandle: z.nullable(z.string()),
      }),
    },
    text: ({ pageTitle, uploadFileName, reportedByHandle }) => {
      const handle = reportedByHandle ?? UNKNOWN_CITIZEN;

      return {
        title: "Neue Meldung im Wiki",
        body: uploadFileName
          ? `${handle} hat den Dateianhang "${uploadFileName}" auf der Seite "${pageTitle}" gemeldet`
          : `${handle} hat die Seite "${pageTitle}" gemeldet`,
      };
    },
    link: () => "/app/wiki/reports",
  }),

  [NotificationKind.WikiCitizenMentioned]: defineNotification({
    appId: AppId.Wiki,
    setting: {
      title: "Erwähnung",
      description:
        "Wenn ich auf einer Wiki-Seite oder in einem Event-Briefing erwähnt werde",
    },
    trigger: z.object({ mentionId: z.cuid2() }),
    payload: {
      version: 1,
      schema: z.object({
        pageId: z.string(),
        pageTitle: z.string(),
        mentionedByHandle: z.nullable(z.string()),
        /** Set for EVENT-namespace (briefing) pages, whose page URL needs it */
        eventId: z.nullable(z.string()),
      }),
    },
    text: ({ pageTitle, mentionedByHandle }) => ({
      title: "Du wurdest im Wiki erwähnt",
      body: mentionedByHandle
        ? `${mentionedByHandle} hat dich auf der Seite "${pageTitle}" erwähnt`
        : `Du wurdest auf der Seite "${pageTitle}" erwähnt`,
    }),
    link: ({ pageId, eventId }) =>
      eventId
        ? `/app/events/${eventId}/briefing/${pageId}`
        : `/app/wiki/${pageId}`,
  }),
};
