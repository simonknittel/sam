import type { Actor } from "../src/actor.js";
import type { ApplicationContext } from "../src/context.js";
import type { OpenDecisionKind } from "../src/openDecisions/openDecision.js";
import { loadOpenDecisions } from "../src/openDecisions/openDecisionSources.js";

export const countOpenDecisions = async (
  context: ApplicationContext,
  actor: Actor,
  kind: OpenDecisionKind,
) => (await loadOpenDecisions(context, actor, kind)).count;

export const listOpenDecisions = async (
  context: ApplicationContext,
  actor: Actor,
  kind: OpenDecisionKind,
) => (await loadOpenDecisions(context, actor, kind)).list();
