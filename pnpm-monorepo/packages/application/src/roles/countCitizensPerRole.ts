import { ACTIVE_CITIZEN_WHERE, AuditEventType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { saveCountsPerEntity } from "../statistics/dailyCounts.js";
import { withSpan } from "../withSpan.js";

export interface CountCitizensPerRoleOutput {
  readonly roleCount: number;
  /** Zero for a repeated run */
  readonly savedCount: number;
}

export const countCitizensPerRole = (
  context: ApplicationContext,
): Promise<CountCitizensPerRoleOutput> =>
  withSpan(context, "countCitizensPerRole", async () => {
    const [roles, roleCounts] = await context.prisma.$transaction(
      async (transaction) => {
        const allRoles = await transaction.role.findMany({
          select: {
            id: true,
          },
        });
        const counts = await transaction.roleAssignment.groupBy({
          by: ["roleId"],
          where: { citizen: ACTIVE_CITIZEN_WHERE },
          _count: {
            citizenId: true,
          },
        });
        return [allRoles, counts] as const;
      },
    );

    const { entityCount: roleCount, savedCount } = await saveCountsPerEntity(
      context,
      {
        table: context.prisma.roleCitizenCount,
        entityIds: roles.map((role) => role.id),
        counts: new Map(
          roleCounts.map((count) => [count.roleId, count._count.citizenId]),
        ),
        toRow: (roleId, day, count) => ({ roleId, day, count }),
      },
    );

    await context.audit.create([
      {
        type: AuditEventType.CITIZENS_PER_ROLE_COUNTED,
        data: { roleCount },
        createdById: null,
      },
    ]);

    return { roleCount, savedCount };
  });
