import { AppId, SearchContentType } from "@sam-monorepo/domain";
import { isEventUpdatable } from "../../events/eventManageRules.js";
import { buildVisibleEventsWhere } from "../../events/eventMembership.js";
import {
  buildVisibleEventTemplatesWhere,
  toEventTemplateViewer,
} from "../../eventTemplates/eventTemplateAccess.js";
import {
  toIds,
  withoutEmptyTexts,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

export const EVENT_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Event,
  appId: AppId.Events,
  hasMeaning: true,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: async ({ prisma, now }) => {
    const events = await prisma.event.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        name: true,
        description: true,
        location: true,
        startTime: true,
        endTime: true,
      },
    });

    return events.map((event) => {
      const isCurrent = isEventUpdatable(event, now());

      return {
        id: event.id,
        title: event.name,
        keywords: withoutEmptyTexts([event.location]),
        tags: [],
        body: event.description ?? "",
        context: isCurrent ? null : "Vergangen",
        date: event.startTime,
        path: `/app/events/${event.id}`,
        isCurrent,
      };
    });
  },
  loadVisibleIds: async ({ prisma }, actor) =>
    actor.authorize("event", "read")
      ? toIds(
          await prisma.event.findMany({
            where: buildVisibleEventsWhere(actor),
            select: { id: true },
          }),
        )
      : [],
};

export const EVENT_TEMPLATE_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.EventTemplate,
  appId: AppId.Events,
  hasMeaning: false,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: async ({ prisma }) => {
    const templates = await prisma.eventTemplate.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, description: true },
    });

    return templates.map((template) => ({
      id: template.id,
      title: template.name,
      keywords: [],
      tags: [],
      body: template.description ?? "",
      context: null,
      date: null,
      path: `/app/events/templates/${template.id}`,
      isCurrent: true,
    }));
  },
  loadVisibleIds: async ({ prisma }, actor) =>
    toIds(
      await prisma.eventTemplate.findMany({
        where: {
          AND: [
            buildVisibleEventTemplatesWhere(toEventTemplateViewer(actor)),
            { deletedAt: null },
          ],
        },
        select: { id: true },
      }),
    ),
};
