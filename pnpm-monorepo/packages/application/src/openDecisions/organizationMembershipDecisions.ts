import { OrganizationMembershipVisibility } from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import { ACTIVE_CITIZEN_WHERE } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  OPEN_DECISION_GROUP_LIMIT,
  type OpenDecisionGroup,
  type OpenDecisionSource,
} from "./openDecision.js";

/**
 * `confirmOrganizationMembership()` needs a citizen and
 * `organizationMembership;confirm`. The decision is in the activity table of
 * the organization, which needs `organization;read` (see
 * `findOrganizationMembershipRows()`).
 */
const mayRead = (actor: Actor) =>
  actor.citizen !== null &&
  actor.authorize("organizationMembership", "confirm") &&
  actor.authorize("organization", "read");

/**
 * The activity table of the organization shows a redacted membership only
 * with this attribute (see `findOrganizationMembershipRows()`). The use case
 * refuses an entry of a deleted citizen.
 */
const buildOpenMembershipWhere = (
  actor: Actor,
): Prisma.OrganizationMembershipHistoryEntryWhereInput => ({
  confirmedAt: null,
  citizen: ACTIVE_CITIZEN_WHERE,
  visibility: {
    in: actor.authorize("organizationMembership", "read", [
      { key: "alsoVisibilityRedacted", value: true },
    ])
      ? [
          OrganizationMembershipVisibility.PUBLIC,
          OrganizationMembershipVisibility.REDACTED,
        ]
      : [OrganizationMembershipVisibility.PUBLIC],
  },
});

const list = async (
  context: ApplicationContext,
  where: Prisma.OrganizationMembershipHistoryEntryWhereInput,
): Promise<OpenDecisionGroup[]> => {
  const groups =
    await context.prisma.organizationMembershipHistoryEntry.groupBy({
      by: ["organizationId"],
      where,
      _count: { _all: true },
      _min: { createdAt: true },
      orderBy: [{ _min: { createdAt: "asc" } }, { organizationId: "asc" }],
      take: OPEN_DECISION_GROUP_LIMIT,
    });

  const organizations = await context.prisma.organization.findMany({
    where: { id: { in: groups.map((group) => group.organizationId) } },
    select: { id: true, name: true },
  });
  const namesById = new Map(
    organizations.map((organization) => [organization.id, organization.name]),
  );

  return groups.flatMap((group): OpenDecisionGroup[] => {
    const name = namesById.get(group.organizationId);
    if (name === undefined || !group._min.createdAt) return [];

    return [
      {
        subjectId: group.organizationId,
        subjectName: name,
        count: group._count._all,
        oldestAt: group._min.createdAt,
      },
    ];
  });
};

export const ORGANIZATION_MEMBERSHIP_DECISIONS: OpenDecisionSource = {
  mayRead,
  load: async (context, actor) => {
    const where = buildOpenMembershipWhere(actor);

    return {
      count: await context.prisma.organizationMembershipHistoryEntry.count({
        where,
      }),
      list: () => list(context, where),
    };
  },
};
