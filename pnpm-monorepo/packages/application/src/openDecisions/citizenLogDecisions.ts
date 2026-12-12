import type { Prisma } from "@sam-monorepo/database/client";
import { getCitizenDisplayName } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import {
  OPEN_DECISION_GROUP_LIMIT,
  type OpenDecisionGroup,
  type OpenDecisions,
} from "./openDecision.js";

const listCitizenLogGroups = async (
  context: ApplicationContext,
  where: Prisma.CitizenLogWhereInput,
): Promise<OpenDecisionGroup[]> => {
  const groups = await context.prisma.citizenLog.groupBy({
    by: ["citizenId"],
    where,
    _count: { _all: true },
    _min: { createdAt: true },
    orderBy: [{ _min: { createdAt: "asc" } }, { citizenId: "asc" }],
    take: OPEN_DECISION_GROUP_LIMIT,
  });

  const citizens = await context.prisma.citizen.findMany({
    where: { id: { in: groups.map((group) => group.citizenId) } },
    select: { id: true, handle: true, deletedAt: true },
  });
  const citizensById = new Map(
    citizens.map((citizen) => [citizen.id, citizen]),
  );

  return groups.flatMap((group): OpenDecisionGroup[] => {
    const citizen = citizensById.get(group.citizenId);
    if (!citizen || !group._min.createdAt) return [];

    return [
      {
        subjectId: citizen.id,
        subjectName: getCitizenDisplayName(citizen),
        count: group._count._all,
        oldestAt: group._min.createdAt,
      },
    ];
  });
};

/** The open logs of the condition, by citizen */
export const loadCitizenLogDecisions = async (
  context: ApplicationContext,
  where: Prisma.CitizenLogWhereInput,
): Promise<OpenDecisions> => ({
  count: await context.prisma.citizenLog.count({ where }),
  list: () => listCitizenLogGroups(context, where),
});
