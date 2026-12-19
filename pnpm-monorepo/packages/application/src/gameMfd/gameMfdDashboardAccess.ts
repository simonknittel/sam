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
import type { Actor, ActorCitizen } from "../actor.js";
import { CITIZEN_REFERENCE_SELECT } from "../citizenReference.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import {
  RemoteControlProgramErrorMessage,
  requireRemoteControlProgramUse,
} from "../remoteControlProgram/index.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";

/**
 * The gate of the app, like the gate of the Game Telemetry Inspector. Each
 * use case of the dashboards starts with it.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, for
 * an admin who assumes the user, or when the switch turned off the Remote
 * Control Program (the message of `RemoteControlProgramErrorMessage`)
 */
export const requireGameMfdUse = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<ActorCitizen> => {
  const citizen = requireRemoteControlProgramUse(actor);

  if (await context.isRemoteControlProgramTurnedOff())
    throw new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff);

  return citizen;
};

/** The admin mode is part of `authorize()`, thus it gives the override permission */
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
  ...(viewer.hasOverridePermission
    ? {}
    : {
        accessGrants: {
          some: buildViewerAccessGrantWhere(
            GAME_MFD_DASHBOARD_ACCESS,
            viewer,
            AccessLevel.View,
          ),
        },
      }),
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
  accentColor: true,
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
 * @throws ForbiddenError the errors of `requireGameMfdUse()`
 * @throws NotFoundError when the dashboard does not exist or is deleted, and
 * also when the actor may not see it: deliberately indistinguishable
 */
export const requireReadableGameMfdDashboard = async (
  context: ApplicationContext,
  actor: Actor,
  dashboardId: string,
): Promise<GameMfdDashboardAccess> => {
  await requireGameMfdUse(context, actor);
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
 * For the save and the deletion: only the owner and the holders of the
 * override permission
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
