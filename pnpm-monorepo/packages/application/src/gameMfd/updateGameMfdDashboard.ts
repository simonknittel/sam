import type { Prisma } from "@sam-monorepo/database/client";
import { AuditEventType } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError } from "../errors.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";
import { requireManageableGameMfdDashboard } from "./gameMfdDashboardAccess.js";
import {
  gameMfdDashboardConfigurationInputSchema,
  parseStoredGameMfdDashboard,
  toSavedDashboardDocument,
} from "./gameMfdDashboardConfiguration.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";
import {
  SAVED_DASHBOARD_SELECT,
  type SavedGameMfdDashboard,
} from "./ownedGameMfdDashboards.js";

export const updateGameMfdDashboardInputSchema =
  gameMfdDashboardConfigurationInputSchema.partial().extend({
    dashboard_id: idSchema,
    expected_updated_at: z.iso
      .datetime()
      .describe(
        "The updated_at of the dashboard from the read or the write before this change. A different time gives a conflict: read the dashboard again.",
      ),
  });

export type UpdateGameMfdDashboardInput = z.output<
  typeof updateGameMfdDashboardInputSchema
>;

/**
 * Changes the given fields. The document is always the full document. A
 * dashboard that changed after the read of the editor gives a conflict, thus
 * two open tabs do not overwrite each other.
 *
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireManageableGameMfdDashboard()`
 * @throws ConflictError when the dashboard changed in the meantime
 * @throws ValidationError with a new or changed widget that is not allowed,
 * for example with a new selected citizen that does not exist
 */
export const updateGameMfdDashboard = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateGameMfdDashboardInput,
): Promise<SavedGameMfdDashboard> =>
  withSpan(context, "updateGameMfdDashboard", async () => {
    const { dashboard } = await requireManageableGameMfdDashboard(
      context,
      actor,
      input.dashboard_id,
    );
    const expectedUpdatedAt = new Date(input.expected_updated_at);
    // Before the check of the widgets, which compares them with this document
    if (dashboard.updatedAt.getTime() !== expectedUpdatedAt.getTime())
      throw new ConflictError(GameMfdErrorMessage.DashboardChanged);

    const document =
      input.document &&
      (await toSavedDashboardDocument(
        context,
        input.document,
        parseStoredGameMfdDashboard(dashboard).document,
      ));

    // Only one of two parallel saves finds the time
    const [updatedDashboard] =
      await context.prisma.gameMfdDashboard.updateManyAndReturn({
        where: {
          id: dashboard.id,
          deletedAt: null,
          updatedAt: expectedUpdatedAt,
        },
        data: {
          name: input.name,
          spacing: input.spacing,
          document: document as Prisma.InputJsonObject | undefined,
          updatedById: actor.citizen?.id ?? null,
        },
        select: SAVED_DASHBOARD_SELECT,
      });
    if (!updatedDashboard)
      throw new ConflictError(GameMfdErrorMessage.DashboardChanged);

    await context.audit.create([
      {
        type: AuditEventType.GAME_MFD_DASHBOARD_UPDATED,
        data: {
          dashboardId: dashboard.id,
          previousName: dashboard.name,
          name: updatedDashboard.name,
        },
        createdById: actor.userId,
      },
    ]);

    return updatedDashboard;
  });
