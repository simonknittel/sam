import type { Prisma } from "@sam-monorepo/database/client";
import { CYCLE_PHASE_WHERE, CyclePhase } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  OPEN_DECISION_GROUP_LIMIT,
  OpenDecisionKind,
  type OpenDecisionGroup,
  type OpenDecisionSource,
} from "./openDecision.js";

/**
 * `updateCycleParticipants()` needs a citizen and
 * `profitDistributionCycle;update`. The decision is on the management page
 * of the cycle, which needs `profitDistributionCycle;manage` and
 * `profitDistributionCycle;read`.
 */
const mayRead = (actor: Actor) =>
  actor.citizen !== null &&
  actor.authorize("profitDistributionCycle", "update") &&
  actor.authorize("profitDistributionCycle", "manage") &&
  actor.authorize("profitDistributionCycle", "read");

/**
 * `PayoutState.AwaitingPayout` (see `getPayoutState()`): the participant
 * accepted the payout and did not cede. Only in the payout phase can a manager
 * set the disbursement (see `updateCycleParticipants()`).
 */
const AWAITING_PAYOUT_WHERE = {
  acceptedAt: { not: null },
  disbursedAt: null,
  cededAt: null,
  cycle: CYCLE_PHASE_WHERE[CyclePhase.Payout],
} as const satisfies Prisma.ProfitDistributionCycleParticipantWhereInput;

const list = async (
  context: ApplicationContext,
): Promise<OpenDecisionGroup[]> => {
  const groups =
    await context.prisma.profitDistributionCycleParticipant.groupBy({
      by: ["cycleId"],
      where: AWAITING_PAYOUT_WHERE,
      _count: { _all: true },
      _min: { acceptedAt: true },
      orderBy: [{ _min: { acceptedAt: "asc" } }, { cycleId: "asc" }],
      take: OPEN_DECISION_GROUP_LIMIT,
    });

  const cycles = await context.prisma.profitDistributionCycle.findMany({
    where: { id: { in: groups.map((group) => group.cycleId) } },
    select: { id: true, title: true },
  });
  const titlesById = new Map(cycles.map((cycle) => [cycle.id, cycle.title]));

  return groups.flatMap((group): OpenDecisionGroup[] => {
    const title = titlesById.get(group.cycleId);
    if (title === undefined || !group._min.acceptedAt) return [];

    return [
      {
        kind: OpenDecisionKind.ProfitDistributionPayout,
        subjectId: group.cycleId,
        subjectName: title,
        count: group._count._all,
        oldestAt: group._min.acceptedAt,
      },
    ];
  });
};

export const PAYOUT_DECISIONS: OpenDecisionSource = {
  mayRead,
  count: (context) =>
    context.prisma.profitDistributionCycleParticipant.count({
      where: AWAITING_PAYOUT_WHERE,
    }),
  list,
};
