import type { Prisma } from "@sam-monorepo/database/client";
import { AccessItemKind, MAXIMUM_OWNED_DASHBOARDS } from "@sam-monorepo/domain";
import {
  buildOwnedAccessItemWhere,
  toAccessOwnerGrantData,
} from "../access/accessOwner.js";
import type { ApplicationContext } from "../context.js";
import { ConflictError } from "../errors.js";
import type { GameMfdDashboardConfiguration } from "./gameMfdDashboardConfiguration.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";

/**
 * The number of the dashboards that the citizen owns. The lock of the citizen
 * lets parallel creates and transfers to the citizen wait until the end of
 * the transaction, thus together they cannot exceed the maximum.
 */
export const lockAndCountOwnedGameMfdDashboards = async (
  transaction: Prisma.TransactionClient,
  citizenId: string,
): Promise<number> => {
  // The foreign keys to the citizen do not wait for this lock
  await transaction.$queryRaw`SELECT 1 FROM "Citizen" WHERE "id" = ${citizenId} FOR NO KEY UPDATE`;

  return transaction.gameMfdDashboard.count({
    where: { deletedAt: null, ...buildOwnedAccessItemWhere(citizenId) },
  });
};

/** The output of each use case that writes a configuration */
export interface SavedGameMfdDashboard {
  readonly id: string;
  readonly name: string;
  /** For the next save (`expected_updated_at`) */
  readonly updatedAt: Date;
}

export const SAVED_DASHBOARD_SELECT = {
  id: true,
  name: true,
  updatedAt: true,
} as const satisfies Prisma.GameMfdDashboardSelect;

/**
 * Creates a dashboard of the citizen without other grants
 *
 * @throws ConflictError with the maximum number of own dashboards
 */
export const createOwnedGameMfdDashboard = (
  context: ApplicationContext,
  citizenId: string,
  name: string,
  { accentColor, spacing, document }: GameMfdDashboardConfiguration,
): Promise<SavedGameMfdDashboard> =>
  context.prisma.$transaction(async (transaction) => {
    const ownedCount = await lockAndCountOwnedGameMfdDashboards(
      transaction,
      citizenId,
    );
    if (ownedCount >= MAXIMUM_OWNED_DASHBOARDS)
      throw new ConflictError(GameMfdErrorMessage.TooManyDashboards);

    return transaction.gameMfdDashboard.create({
      data: {
        name,
        accentColor,
        spacing,
        document: document as Prisma.InputJsonObject,
        createdById: citizenId,
        updatedById: citizenId,
        accessGrants: {
          create: toAccessOwnerGrantData(
            AccessItemKind.GameMfdDashboard,
            citizenId,
            citizenId,
          ),
        },
      },
      select: SAVED_DASHBOARD_SELECT,
    });
  });
