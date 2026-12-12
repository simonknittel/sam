import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { EVENT_APPLICATION_DECISIONS } from "./eventApplicationDecisions.js";
import { IDENTITY_REPORT_DECISIONS } from "./identityReportDecisions.js";
import { LINEUP_APPLICATION_DECISIONS } from "./lineupApplicationDecisions.js";
import { NOTE_DECISIONS } from "./noteDecisions.js";
import {
  NO_OPEN_DECISIONS,
  OpenDecisionKind,
  type OpenDecisions,
  type OpenDecisionSource,
} from "./openDecision.js";
import { ORGANIZATION_MEMBERSHIP_DECISIONS } from "./organizationMembershipDecisions.js";
import { PAYOUT_DECISIONS } from "./payoutDecisions.js";
import { WIKI_REPORT_DECISIONS } from "./wikiReportDecisions.js";

/**
 * The decisions that wait for an actor. Each source only reads, with the
 * permission rules of the use case that makes the decision.
 */
const OPEN_DECISION_SOURCES: Readonly<
  Record<OpenDecisionKind, OpenDecisionSource>
> = {
  [OpenDecisionKind.EventApplication]: EVENT_APPLICATION_DECISIONS,
  [OpenDecisionKind.LineupPositionApplication]: LINEUP_APPLICATION_DECISIONS,
  [OpenDecisionKind.SpynetIdentityReport]: IDENTITY_REPORT_DECISIONS,
  [OpenDecisionKind.SpynetNote]: NOTE_DECISIONS,
  [OpenDecisionKind.SpynetOrganizationMembership]:
    ORGANIZATION_MEMBERSHIP_DECISIONS,
  [OpenDecisionKind.WikiReport]: WIKI_REPORT_DECISIONS,
  [OpenDecisionKind.ProfitDistributionPayout]: PAYOUT_DECISIONS,
};

export const loadOpenDecisions = (
  context: ApplicationContext,
  actor: Actor,
  kind: OpenDecisionKind,
): Promise<OpenDecisions> =>
  withSpan(context, "loadOpenDecisions", async (span) => {
    span.setAttribute("open_decision.kind", kind);

    const source = OPEN_DECISION_SOURCES[kind];
    if (!source.mayRead(actor)) return NO_OPEN_DECISIONS;

    return source.load(context, actor);
  });
