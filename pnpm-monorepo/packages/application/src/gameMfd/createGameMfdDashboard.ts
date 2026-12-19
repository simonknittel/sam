import { AuditEventType } from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { requireGameMfdUse } from "./gameMfdDashboardAccess.js";
import {
  gameMfdDashboardConfigurationInputSchema,
  toSavedDashboardDocument,
} from "./gameMfdDashboardConfiguration.js";
import {
  createOwnedGameMfdDashboard,
  type CreatedGameMfdDashboard,
} from "./ownedGameMfdDashboards.js";

export const createGameMfdDashboardInputSchema =
  gameMfdDashboardConfigurationInputSchema;

export type CreateGameMfdDashboardInput = z.output<
  typeof createGameMfdDashboardInputSchema
>;

/**
 * Each user of the app can create dashboards. The creator is the owner.
 *
 * @throws ForbiddenError the errors of `requireGameMfdUse()`
 * @throws ConflictError with the maximum number of own dashboards
 * @throws ValidationError with a widget that is not allowed
 */
export const createGameMfdDashboard = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateGameMfdDashboardInput,
): Promise<CreatedGameMfdDashboard> =>
  withSpan(context, "createGameMfdDashboard", async () => {
    const citizen = await requireGameMfdUse(context, actor);

    const dashboard = await createOwnedGameMfdDashboard(
      context,
      citizen.id,
      input.name,
      {
        accentColor: input.accent_color,
        spacing: input.spacing,
        document: toSavedDashboardDocument(input.document, null),
      },
    );

    await context.audit.create([
      {
        type: AuditEventType.GAME_MFD_DASHBOARD_CREATED,
        data: { dashboardId: dashboard.id, name: dashboard.name },
        createdById: actor.userId,
      },
    ]);

    return dashboard;
  });
