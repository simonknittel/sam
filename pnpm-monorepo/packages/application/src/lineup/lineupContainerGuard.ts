import {
  eventContainerColumns,
  EventContainerKind,
  type EventContainer,
  type EventContainerColumns,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  requireEditableEventTemplate,
  requireReadableEventTemplate,
} from "../eventTemplates/eventTemplateAccess.js";
import {
  requireManageableEventLineup,
  requireReadableEventLineup,
} from "./lineupGuards.js";

/** Templates never freeze */
export const requireEditableLineupContainer = async (
  context: ApplicationContext,
  actor: Actor,
  container: EventContainer,
): Promise<EventContainerColumns> => {
  switch (container.kind) {
    case EventContainerKind.Event:
      await requireManageableEventLineup(context, actor, container.id);
      break;

    case EventContainerKind.Template:
      await requireEditableEventTemplate(context, actor, container.id);
      break;

    default:
      throw new Error(
        `Unknown lineup container kind: ${container.kind satisfies never}`,
      );
  }

  return eventContainerColumns(container);
};

export const requireReadableLineupContainer = async (
  context: ApplicationContext,
  actor: Actor,
  container: EventContainer,
): Promise<EventContainerColumns> => {
  switch (container.kind) {
    case EventContainerKind.Event:
      await requireReadableEventLineup(context, actor, container.id);
      break;

    case EventContainerKind.Template:
      await requireReadableEventTemplate(context, actor, container.id);
      break;

    default:
      throw new Error(
        `Unknown lineup container kind: ${container.kind satisfies never}`,
      );
  }

  return eventContainerColumns(container);
};
