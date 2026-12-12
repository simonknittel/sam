import { AccessItemKind } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { loadEventTemplateAccessTarget } from "../eventTemplates/eventTemplateAccessTarget.js";
import { loadEventAccessTarget } from "../events/eventAccessTarget.js";
import { loadTaskAccessTarget } from "../tasks/taskAccessTarget.js";
import { loadWikiPageAccessTarget } from "../wiki/wikiPageAccessTargets.js";
import type { AccessGrantItem } from "./accessGrantRows.js";
import type { AccessTarget } from "./accessTarget.js";

/**
 * The item with the access of the actor and the rules of its kind. Each kind
 * has its loader in its own module.
 *
 * @throws NotFoundError when the item does not exist or the actor cannot see
 * it
 */
export const loadAccessTarget = (
  context: ApplicationContext,
  actor: Actor,
  item: AccessGrantItem,
): Promise<AccessTarget> => {
  switch (item.kind) {
    case AccessItemKind.EventTemplate:
      return loadEventTemplateAccessTarget(context, actor, item.id);

    case AccessItemKind.WikiPage:
    case AccessItemKind.BriefingPage:
      return loadWikiPageAccessTarget(context, actor, item.kind, item.id);

    case AccessItemKind.Event:
      return loadEventAccessTarget(context, actor, item.id);

    case AccessItemKind.Task:
      return loadTaskAccessTarget(context, actor, item.id);

    default:
      throw new Error(`Unknown access item kind: ${item.kind satisfies never}`);
  }
};
