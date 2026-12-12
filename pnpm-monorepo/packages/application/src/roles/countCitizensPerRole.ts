import { ACTIVE_CITIZEN_WHERE, AuditEventType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { getCountedDay } from "../statistics/dailyCounts.js";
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
    const { day } = getCountedDay(context.now());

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

    const citizenCountByRoleId = new Map(
      roleCounts.map((roleCount) => [
        roleCount.roleId,
        roleCount._count.citizenId,
      ]),
    );

    const created = await context.prisma.roleCitizenCount.createMany({
      data: roles.map((role) => ({
        roleId: role.id,
        day,
        count: citizenCountByRoleId.get(role.id) ?? 0,
      })),
      skipDuplicates: true,
    });

    await context.audit.create([
      {
        type: AuditEventType.CITIZENS_PER_ROLE_COUNTED,
        data: { roleCount: roles.length },
        createdById: null,
      },
    ]);

    return { roleCount: roles.length, savedCount: created.count };
  });
