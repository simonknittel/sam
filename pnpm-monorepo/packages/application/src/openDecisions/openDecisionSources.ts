import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { EVENT_APPLICATION_DECISIONS } from "./eventApplicationDecisions.js";
import { IDENTITY_REPORT_DECISIONS } from "./identityReportDecisions.js";
import { LINEUP_APPLICATION_DECISIONS } from "./lineupApplicationDecisions.js";
import {
  OpenDecisionKind,
  type OpenDecisionGroup,
  type OpenDecisionSource,
} from "./openDecision.js";
import { ORGANIZATION_MEMBERSHIP_DECISIONS } from "./organizationMembershipDecisions.js";
import { PAYOUT_DECISIONS } from "./payoutDecisions.js";
import { WIKI_REPORT_DECISIONS } from "./wikiReportDecisions.js";

/**
 * The decisions that wait for an actor. Each source only reads, with the
 * permission rules of the use case that makes the decision.
 */
export const OPEN_DECISION_SOURCES: Readonly<
  Record<OpenDecisionKind, OpenDecisionSource>
> = {
  [OpenDecisionKind.EventApplication]: EVENT_APPLICATION_DECISIONS,
  [OpenDecisionKind.LineupPositionApplication]: LINEUP_APPLICATION_DECISIONS,
  [OpenDecisionKind.SpynetIdentityReport]: IDENTITY_REPORT_DECISIONS,
  [OpenDecisionKind.SpynetOrganizationMembership]:
    ORGANIZATION_MEMBERSHIP_DECISIONS,
  [OpenDecisionKind.WikiReport]: WIKI_REPORT_DECISIONS,
  [OpenDecisionKind.ProfitDistributionPayout]: PAYOUT_DECISIONS,
};

export const countOpenDecisions = (
  context: ApplicationContext,
  actor: Actor,
  kind: OpenDecisionKind,
): Promise<number> =>
  withSpan(context, "countOpenDecisions", async (span) => {
    span.setAttribute("open_decision.kind", kind);

    const source = OPEN_DECISION_SOURCES[kind];
    if (!source.mayRead(actor)) return 0;

    return source.count(context, actor);
  });

export const listOpenDecisions = (
  context: ApplicationContext,
  actor: Actor,
  kind: OpenDecisionKind,
): Promise<OpenDecisionGroup[]> =>
  withSpan(context, "listOpenDecisions", async (span) => {
    span.setAttribute("open_decision.kind", kind);

    const source = OPEN_DECISION_SOURCES[kind];
    if (!source.mayRead(actor)) return [];

    return source.list(context, actor);
  });
