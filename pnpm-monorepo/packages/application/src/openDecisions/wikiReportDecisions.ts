import type { Actor } from "../actor.js";
import { OPEN_WIKI_REPORT_WHERE } from "../wiki/wikiPageReportRows.js";
import type { OpenDecisionSource } from "./openDecision.js";

/** `resolveWikiPageReport()` needs `wiki;manage` and a citizen */
const mayRead = (actor: Actor) =>
  actor.authorize("wiki", "manage") && actor.citizen !== null;

export const WIKI_REPORT_DECISIONS: OpenDecisionSource = {
  mayRead,
  count: (context) =>
    context.prisma.wikiPageReport.count({ where: OPEN_WIKI_REPORT_WHERE }),
};
