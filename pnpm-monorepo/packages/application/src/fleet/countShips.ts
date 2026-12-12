import {
  ACTIVE_CITIZEN_WHERE,
  AuditEventType,
  ORG_ID,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { saveCountsPerEntity } from "../statistics/dailyCounts.js";
import { withSpan } from "../withSpan.js";

export interface CountShipsOutput {
  readonly memberCount: number;
  readonly variantCount: number;
  /** Zero for a repeated run */
  readonly savedCount: number;
}

/** All members count, also the members with a redacted membership */
export const countShips = (
  context: ApplicationContext,
): Promise<CountShipsOutput> =>
  withSpan(context, "countShips", async () => {
    const memberships =
      await context.prisma.activeOrganizationMembership.findMany({
        where: { organizationId: ORG_ID, citizen: ACTIVE_CITIZEN_WHERE },
        select: { citizenId: true },
      });
    if (memberships.length === 0)
      return { memberCount: 0, variantCount: 0, savedCount: 0 };

    const [variants, shipCounts] = await Promise.all([
      context.prisma.variant.findMany({ select: { id: true } }),
      context.prisma.ship.groupBy({
        by: ["variantId"],
        where: {
          deletedAt: null,
          ownerId: {
            in: memberships.map((membership) => membership.citizenId),
          },
        },
        _count: { id: true },
      }),
    ]);

    const { entityCount: variantCount, savedCount } = await saveCountsPerEntity(
      context,
      {
        table: context.prisma.variantShipCount,
        entityIds: variants.map((variant) => variant.id),
        counts: new Map(
          shipCounts.map((count) => [count.variantId, count._count.id]),
        ),
        toRow: (variantId, day, count) => ({ variantId, day, count }),
      },
    );

    await context.audit.create([
      {
        type: AuditEventType.SHIPS_PER_VARIANT_COUNTED,
        data: { variantCount },
        createdById: null,
      },
    ]);

    return { memberCount: memberships.length, variantCount, savedCount };
  });
