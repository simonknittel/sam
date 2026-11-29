import type { Prisma } from "@sam-monorepo/database/client";
import { currentStateSchema, type CurrentState } from "@sam-monorepo/domain";

export const CURRENT_STATE_SELECT = {
  ownerId: true,
  capabilityId: true,
  capabilityVersion: true,
  connectorId: true,
  value: true,
  gameEnvironment: true,
  gameBuild: true,
  observedAt: true,
  receivedAt: true,
} as const satisfies Prisma.RemoteControlProgramCurrentStateSelect;

type CurrentStateRow = Prisma.RemoteControlProgramCurrentStateGetPayload<{
  select: typeof CURRENT_STATE_SELECT;
}>;

/**
 * Validates a row with the schema of the catalog. Null for a row of a
 * capability version that the catalog does not accept any more, or for a
 * row that the schema refuses.
 */
export const toCurrentState = (row: CurrentStateRow): CurrentState | null => {
  const result = currentStateSchema.safeParse({
    capability_id: row.capabilityId,
    capability_version: row.capabilityVersion,
    value: row.value,
    owner_id: row.ownerId,
    connector_id: row.connectorId,
    observed_at: row.observedAt.toISOString(),
    received_at: row.receivedAt.toISOString(),
    game_environment: row.gameEnvironment,
    game_build: row.gameBuild,
  });

  return result.success ? result.data : null;
};
