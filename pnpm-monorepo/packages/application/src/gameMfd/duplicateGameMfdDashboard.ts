import { AuditEventType, dashboardNameSchema } from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { requireReadableGameMfdDashboard } from "./gameMfdDashboardAccess.js";
import { parseStoredGameMfdDashboard } from "./gameMfdDashboardConfiguration.js";
import {
  createOwnedGameMfdDashboard,
  type CreatedGameMfdDashboard,
} from "./ownedGameMfdDashboards.js";

export const duplicateGameMfdDashboardInputSchema = z.object({
  source_dashboard_id: idSchema,
  name: dashboardNameSchema,
});

export type DuplicateGameMfdDashboardInput = z.output<
  typeof duplicateGameMfdDashboardInputSchema
>;

/**
 * View is enough: the copy is a new dashboard of the actor. The grants
 * deliberately do not carry over.
 *
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireReadableGameMfdDashboard()`
 * @throws ConflictError with the maximum number of own dashboards
 */
export const duplicateGameMfdDashboard = (
  context: ApplicationContext,
  actor: Actor,
  input: DuplicateGameMfdDashboardInput,
): Promise<CreatedGameMfdDashboard> =>
  withSpan(context, "duplicateGameMfdDashboard", async () => {
    const { dashboard: source } = await requireReadableGameMfdDashboard(
      context,
      actor,
      input.source_dashboard_id,
    );

    const dashboard = await createOwnedGameMfdDashboard(
      context,
      requireCitizen(actor).id,
      input.name,
      parseStoredGameMfdDashboard(source),
    );

    await context.audit.create([
      {
        type: AuditEventType.GAME_MFD_DASHBOARD_DUPLICATED,
        data: {
          dashboardId: dashboard.id,
          name: dashboard.name,
          sourceDashboardId: source.id,
          sourceName: source.name,
        },
        createdById: actor.userId,
      },
    ]);

    return dashboard;
  });
