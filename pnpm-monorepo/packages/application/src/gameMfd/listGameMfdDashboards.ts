import type { AccessCapabilities } from "@sam-monorepo/domain";
import * as z from "zod";
import { getAccessOwner, toAccessGrants } from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import {
  toCitizenReference,
  type CitizenReference,
} from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import {
  cursorSchema,
  pageLimitSchema,
  paginateByCursor,
} from "../pagination.js";
import { requireRemoteControlProgramOn } from "../remoteControlProgram/index.js";
import { withSpan } from "../withSpan.js";
import {
  buildVisibleGameMfdDashboardsWhere,
  GAME_MFD_DASHBOARD_ACCESS_SELECT,
  resolveGameMfdDashboardAccess,
  toGameMfdDashboardViewer,
} from "./gameMfdDashboardAccess.js";

/** Why the viewer sees a dashboard in the list */
export enum GameMfdDashboardRelation {
  Own = "own",
  /** A grant names the viewer */
  Shared = "shared",
}

export interface GameMfdDashboardListEntry {
  readonly id: string;
  readonly name: string;
  readonly relation: GameMfdDashboardRelation;
  /** Null: no owner */
  readonly owner: CitizenReference | null;
  /** The dashboard has grants besides the owner */
  readonly isShared: boolean;
  readonly permissions: AccessCapabilities;
  readonly updatedAt: Date;
}

/**
 * The dashboards that the actor can see, sorted by the name, without their
 * configuration
 *
 * @throws ForbiddenError the errors of `requireRemoteControlProgramOn()`
 */
export const listGameMfdDashboards = (
  context: ApplicationContext,
  actor: Actor,
): Promise<GameMfdDashboardListEntry[]> =>
  withSpan(context, "listGameMfdDashboards", async () => {
    await requireRemoteControlProgramOn(context, actor);
    const viewer = toGameMfdDashboardViewer(actor);

    const dashboards = await context.prisma.gameMfdDashboard.findMany({
      where: buildVisibleGameMfdDashboardsWhere(viewer),
      select: {
        ...GAME_MFD_DASHBOARD_ACCESS_SELECT,
        name: true,
        updatedAt: true,
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });

    return dashboards.flatMap((dashboard) => {
      const permissions = resolveGameMfdDashboardAccess(dashboard, viewer);
      if (!permissions.canView) return [];

      return [
        {
          id: dashboard.id,
          name: dashboard.name,
          relation: permissions.isOwner
            ? GameMfdDashboardRelation.Own
            : GameMfdDashboardRelation.Shared,
          owner: toCitizenReference(getAccessOwner(dashboard.accessGrants)),
          isShared: toAccessGrants(dashboard.accessGrants).length > 0,
          permissions,
          updatedAt: dashboard.updatedAt,
        },
      ];
    });
  });

export const listGameMfdDashboardPageInputSchema = z.object({
  limit: pageLimitSchema,
  cursor: cursorSchema.optional(),
});

export type ListGameMfdDashboardPageInput = z.output<
  typeof listGameMfdDashboardPageInputSchema
>;

export interface GameMfdDashboardPage {
  readonly dashboards: GameMfdDashboardListEntry[];
  readonly nextCursor: string | null;
}

/**
 * One page of `listGameMfdDashboards()`. The app shows all dashboards.
 *
 * @throws ForbiddenError the errors of `listGameMfdDashboards()`
 * @throws ValidationError with an unknown cursor
 */
export const listGameMfdDashboardPage = async (
  context: ApplicationContext,
  actor: Actor,
  { limit, cursor }: ListGameMfdDashboardPageInput,
): Promise<GameMfdDashboardPage> => {
  const { items, nextCursor } = paginateByCursor(
    await listGameMfdDashboards(context, actor),
    { cursor, pageSize: limit, getCursor: ({ id }) => id },
  );

  return { dashboards: items, nextCursor };
};
