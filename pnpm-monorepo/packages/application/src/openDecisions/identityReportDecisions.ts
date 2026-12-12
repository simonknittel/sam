import type { Prisma } from "@sam-monorepo/database/client";
import {
  ACTIVE_CITIZEN_WHERE,
  getCitizenDisplayName,
  IDENTITY_LOG_TYPES,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { getReadableCitizenLogWhere } from "../spynet/readableCitizenLogWhere.js";
import {
  OPEN_DECISION_GROUP_LIMIT,
  OpenDecisionKind,
  type OpenDecisionGroup,
  type OpenDecisionSource,
} from "./openDecision.js";

/**
 * `confirmCitizenLog()` needs the permission `<type>;confirm` (see
 * `authorizeCitizenLogOperation()`). The decision is on the profile of the
 * citizen, which needs `citizen;read`.
 */
const mayRead = (actor: Actor) =>
  actor.authorize("citizen", "read") &&
  IDENTITY_LOG_TYPES.some((type) => actor.authorize(type, "confirm"));

/**
 * An identity log without a decision is readable only with the permission to
 * confirm its type, and the profile shows a Discord ID or a TeamSpeak ID only
 * with its read permission (see `getReadableCitizenLogWhere()`). The logs of a
 * deleted citizen are read only (see `requireActiveCitizenLog()`).
 */
const buildOpenIdentityLogWhere = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<Prisma.CitizenLogWhereInput> => ({
  AND: [
    await getReadableCitizenLogWhere(context, actor, IDENTITY_LOG_TYPES),
    { confirmed: null, citizen: ACTIVE_CITIZEN_WHERE },
  ],
});

const list = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<OpenDecisionGroup[]> => {
  const groups = await context.prisma.citizenLog.groupBy({
    by: ["citizenId"],
    where: await buildOpenIdentityLogWhere(context, actor),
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
        kind: OpenDecisionKind.SpynetIdentityReport,
        subjectId: citizen.id,
        subjectName: getCitizenDisplayName(citizen),
        count: group._count._all,
        oldestAt: group._min.createdAt,
      },
    ];
  });
};

export const IDENTITY_REPORT_DECISIONS: OpenDecisionSource = {
  mayRead,
  count: async (context, actor) =>
    context.prisma.citizenLog.count({
      where: await buildOpenIdentityLogWhere(context, actor),
    }),
  list,
};
