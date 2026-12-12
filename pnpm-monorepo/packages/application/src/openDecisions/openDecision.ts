import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

/**
 * The kinds of the decisions that wait for an actor. The subject of a group
 * is the entity whose page has the control of the decision.
 */
export enum OpenDecisionKind {
  /** Subject: the event (its participants page) */
  EventApplication = "event_application",
  /** Subject: the event (its lineup page) */
  LineupPositionApplication = "lineup_position_application",
  /** Subject: the citizen (its profile page) */
  SpynetIdentityReport = "spynet_identity_report",
  /** Subject: the citizen (its notes page) */
  SpynetNote = "spynet_note",
  /** Subject: the organization (its page, in the activity table) */
  SpynetOrganizationMembership = "spynet_organization_membership",
  /** Subject: the reported wiki page (the decisions are on the reports page of the wiki) */
  WikiReport = "wiki_report",
  /** Subject: the SINcome cycle (its management page) */
  ProfitDistributionPayout = "profit_distribution_payout",
}

/** One subject with open decisions, for example one event with its open applications */
export interface OpenDecisionGroup {
  /** The id of the subject (see `OpenDecisionKind`) */
  readonly subjectId: string;
  /** For example the name of the event or the handle of the citizen */
  readonly subjectName: string;
  /** The number of the open decisions of the subject */
  readonly count: number;
  /** The time of the oldest open decision of the subject */
  readonly oldestAt: Date;
}

/** The open decisions of one kind for one actor */
export interface OpenDecisions {
  /** All open decisions, also of the groups that `list` leaves out */
  readonly count: number;
  /**
   * At most `OPEN_DECISION_GROUP_LIMIT` groups, the oldest first. A source
   * that needs a query for the groups runs it only when the caller reads
   * them: the dots of the apps need only the count.
   */
  readonly list: () => Promise<OpenDecisionGroup[]>;
}

export interface OpenDecisionSource {
  /**
   * The permissions without a database query. When it is false, the actor
   * can decide nothing of the kind.
   */
  readonly mayRead: (actor: Actor) => boolean;
  readonly load: (
    context: ApplicationContext,
    actor: Actor,
  ) => Promise<OpenDecisions>;
}

/** The dashboard shows a short list, the pages of the subjects show all */
export const OPEN_DECISION_GROUP_LIMIT = 10;

export const NO_OPEN_DECISIONS: OpenDecisions = {
  count: 0,
  list: () => Promise.resolve([]),
};

const compareOpenDecisionGroups = (
  first: OpenDecisionGroup,
  second: OpenDecisionGroup,
) =>
  first.oldestAt.getTime() - second.oldestAt.getTime() ||
  first.subjectName.localeCompare(second.subjectName, "de");

/**
 * For a source that checks few subjects in memory with the rules of the use
 * case: one load gives the count and the groups
 */
export const createInMemoryDecisionSource = (
  mayRead: OpenDecisionSource["mayRead"],
  loadGroups: (
    context: ApplicationContext,
    actor: Actor,
  ) => Promise<OpenDecisionGroup[]>,
): OpenDecisionSource => ({
  mayRead,
  load: async (context, actor) => {
    const groups = await loadGroups(context, actor);

    return {
      count: groups.reduce((sum, group) => sum + group.count, 0),
      list: () =>
        Promise.resolve(
          groups
            .toSorted(compareOpenDecisionGroups)
            .slice(0, OPEN_DECISION_GROUP_LIMIT),
        ),
    };
  },
});

/** The earliest of the dates, for the groups that the sources compute in memory */
export const getOldestDate = (dates: readonly Date[]): Date | null =>
  dates.reduce<Date | null>(
    (oldest, date) => (oldest === null || date < oldest ? date : oldest),
    null,
  );
