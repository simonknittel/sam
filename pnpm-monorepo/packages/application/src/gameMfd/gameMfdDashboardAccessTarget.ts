import {
  AccessItemKind,
  GAME_MFD_DASHBOARD_ACCESS,
  MAXIMUM_OWNED_DASHBOARDS,
} from "@sam-monorepo/domain";
import { getAccessOwnerId, toAccessGrants } from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { AccessTarget } from "../access/accessTarget.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError } from "../errors.js";
import { requireReadableGameMfdDashboard } from "./gameMfdDashboardAccess.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";
import { lockAndCountOwnedGameMfdDashboards } from "./ownedGameMfdDashboards.js";

/**
 * A change of the access does not write the dashboard: `updatedAt` is the
 * time of its configuration, thus an open editor can still save.
 *
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireReadableGameMfdDashboard()`
 */
export const loadGameMfdDashboardAccessTarget = async (
  context: ApplicationContext,
  actor: Actor,
  dashboardId: string,
): Promise<AccessTarget> => {
  const { dashboard, permissions } = await requireReadableGameMfdDashboard(
    context,
    actor,
    dashboardId,
  );
  const item = {
    kind: AccessItemKind.GameMfdDashboard,
    id: dashboard.id,
  } as const;

  return {
    item,
    configuration: GAME_MFD_DASHBOARD_ACCESS,
    grants: toAccessGrants(dashboard.accessGrants),
    ownerId: getAccessOwnerId(dashboard.accessGrants),
    canChangeAccess: permissions.canChangeAccess,
    canTransferOwner: permissions.canTransferOwner,
    auditScope: {},
    notFoundMessage: GameMfdErrorMessage.DashboardNotFound,
    validateGrants: () => Promise.resolve(),
    validateOwner: () => Promise.resolve(),
    writeGrants: async (transaction, _previousGrants, newGrants) => {
      await replaceAccessGrantsInTransaction(
        transaction,
        item,
        newGrants,
        actor.citizen?.id ?? null,
      );

      return [];
    },
    writeOwner: async (transaction, ownerId) => {
      const ownedCount = await lockAndCountOwnedGameMfdDashboards(
        transaction,
        ownerId,
      );
      // The count includes the transferred dashboard
      if (ownedCount > MAXIMUM_OWNED_DASHBOARDS)
        throw new ConflictError(
          GameMfdErrorMessage.NewOwnerHasTooManyDashboards,
        );
    },
  };
};
