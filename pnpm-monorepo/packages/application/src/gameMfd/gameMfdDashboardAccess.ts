import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessLevel,
  GAME_MFD_DASHBOARD_ACCESS,
  resolveAccess,
  type AccessCapabilities,
  type AccessViewer,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  getAccessOwnerId,
  toAccessGrants,
  type AccessGrantRow,
} from "../access/accessGrantRows.js";
import { buildViewerAccessGrantWhere } from "../access/accessGrantWhere.js";
import { toAccessViewer } from "../access/accessViewer.js";
import type { Actor } from "../actor.js";
import { CITIZEN_REFERENCE_SELECT } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import { requireRemoteControlProgramOn } from "../remoteControlProgram/index.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";

export const toGameMfdDashboardViewer = (actor: Actor): AccessViewer =>
  toAccessViewer(actor, GAME_MFD_DASHBOARD_ACCESS);

/**
 * The database filter of the check `resolveAccess()` with
 * `GAME_MFD_DASHBOARD_ACCESS`: the dashboards where the viewer has View. The
 * owner grant includes View.
 */
export const buildVisibleGameMfdDashboardsWhere = (
  viewer: AccessViewer,
): Prisma.GameMfdDashboardWhereInput => ({
  deletedAt: null,
  accessGrants: {
    some: buildViewerAccessGrantWhere(
      GAME_MFD_DASHBOARD_ACCESS,
      viewer,
      AccessLevel.View,
    ),
  },
});

/** The owner grant is one of the grants */
export const GAME_MFD_DASHBOARD_ACCESS_SELECT = {
  id: true,
  deletedAt: true,
  accessGrants: {
    select: {
      ...ACCESS_GRANT_SELECT,
      granteeCitizen: { select: CITIZEN_REFERENCE_SELECT },
    },
  },
} as const satisfies Prisma.GameMfdDashboardSelect;

/** The capabilities of the viewer on one dashboard */
export const resolveGameMfdDashboardAccess = (
  dashboard: {
    readonly deletedAt: Date | null;
    readonly accessGrants: readonly AccessGrantRow[];
  },
  viewer: AccessViewer,
): AccessCapabilities =>
  resolveAccess({
    configuration: GAME_MFD_DASHBOARD_ACCESS,
    item: {
      ownerId: getAccessOwnerId(dashboard.accessGrants),
      deletedAt: dashboard.deletedAt,
      grants: toAccessGrants(dashboard.accessGrants),
    },
    viewer,
  });

const DASHBOARD_SELECT = {
  ...GAME_MFD_DASHBOARD_ACCESS_SELECT,
  name: true,
  spacing: true,
  document: true,
  updatedAt: true,
} as const satisfies Prisma.GameMfdDashboardSelect;

type GameMfdDashboardRow = Prisma.GameMfdDashboardGetPayload<{
  select: typeof DASHBOARD_SELECT;
}>;

export interface GameMfdDashboardAccess {
  readonly dashboard: GameMfdDashboardRow;
  readonly permissions: AccessCapabilities;
}

/**
 * @throws ForbiddenError the errors of `requireRemoteControlProgramOn()`
 * @throws NotFoundError when the dashboard does not exist or is deleted, and
 * also when the actor may not see it: deliberately indistinguishable
 */
export const requireReadableGameMfdDashboard = async (
  context: ApplicationContext,
  actor: Actor,
  dashboardId: string,
): Promise<GameMfdDashboardAccess> => {
  await requireRemoteControlProgramOn(context, actor);
  const viewer = toGameMfdDashboardViewer(actor);

  const dashboard = await context.prisma.gameMfdDashboard.findFirst({
    where: {
      AND: [{ id: dashboardId }, buildVisibleGameMfdDashboardsWhere(viewer)],
    },
    select: DASHBOARD_SELECT,
  });
  if (!dashboard)
    throw new NotFoundError(GameMfdErrorMessage.DashboardNotFound);

  const permissions = resolveGameMfdDashboardAccess(dashboard, viewer);
  if (!permissions.canView)
    throw new NotFoundError(GameMfdErrorMessage.DashboardNotFound);

  return { dashboard, permissions };
};

/**
 * For the save and the deletion: only the owner
 *
 * @throws ForbiddenError when the actor can only see the dashboard, and the
 * errors of `requireReadableGameMfdDashboard()`
 */
export const requireManageableGameMfdDashboard = async (
  context: ApplicationContext,
  actor: Actor,
  dashboardId: string,
): Promise<GameMfdDashboardAccess> => {
  const access = await requireReadableGameMfdDashboard(
    context,
    actor,
    dashboardId,
  );
  if (!access.permissions.canManage)
    throw new ForbiddenError("The user cannot change the dashboard");

  return access;
};
