import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { requireManageableGameMfdDashboard } from "./gameMfdDashboardAccess.js";

export const deleteGameMfdDashboardInputSchema = z.object({
  dashboard_id: idSchema,
});

export type DeleteGameMfdDashboardInput = z.output<
  typeof deleteGameMfdDashboardInputSchema
>;

export interface DeleteGameMfdDashboardOutput {
  readonly dashboard_id: string;
}

/**
 * The deletion has no restore: after it, the dashboard exists for nobody
 *
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireManageableGameMfdDashboard()`
 */
export const deleteGameMfdDashboard = (
  context: ApplicationContext,
  actor: Actor,
  input: DeleteGameMfdDashboardInput,
): Promise<DeleteGameMfdDashboardOutput> =>
  withSpan(context, "deleteGameMfdDashboard", async () => {
    const { dashboard } = await requireManageableGameMfdDashboard(
      context,
      actor,
      input.dashboard_id,
    );

    // Only one of two parallel requests deletes it. The result is the same.
    const { count } = await context.prisma.gameMfdDashboard.updateMany({
      where: { id: dashboard.id, deletedAt: null },
      data: {
        deletedAt: context.now(),
        deletedById: actor.citizen?.id ?? null,
      },
    });

    if (count > 0)
      await context.audit.create([
        {
          type: AuditEventType.GAME_MFD_DASHBOARD_DELETED,
          data: { dashboardId: dashboard.id, name: dashboard.name },
          createdById: actor.userId,
        },
      ]);

    return { dashboard_id: dashboard.id };
  });
