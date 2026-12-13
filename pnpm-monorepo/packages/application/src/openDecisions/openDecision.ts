import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

/** The kinds of the decisions that wait for an actor */
export enum OpenDecisionKind {
  EventApplication = "event_application",
  LineupPositionApplication = "lineup_position_application",
  WikiReport = "wiki_report",
}

export interface OpenDecisionSource {
  /**
   * The permissions without a database query. When it is false, the actor
   * can decide nothing of the kind.
   */
  readonly mayRead: (actor: Actor) => boolean;
  readonly count: (
    context: ApplicationContext,
    actor: Actor,
  ) => Promise<number>;
}
