import {
  Prisma,
  type RemoteControlProgramCurrentState,
} from "@sam-monorepo/database/client";
import {
  CAPABILITY_CATALOG,
  currentStateSchema,
  type CurrentState,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import type * as z from "zod";
import type { ApplicationContext } from "../../context.js";

type CurrentStateRow = Pick<
  RemoteControlProgramCurrentState,
  | "ownerId"
  | "capabilityId"
  | "capabilityVersion"
  | "connectorId"
  | "value"
  | "gameEnvironment"
  | "gameBuild"
  | "observedAt"
  | "receivedAt"
>;

/** The owners of one capability */
export interface CurrentStateFilter {
  readonly capabilityId: StateCapabilityId;
  readonly ownerIds: readonly string[];
}

/**
 * The current state with the newest observation of each owner and
 * capability, of all runtimes and connectors. The table keeps one current
 * state for each runtime, also for a runtime that the owner does not use any
 * more. The read gives only the newest of them.
 *
 * Only the gRPC connector supplies states, thus the read ignores the priority
 * of the connectors (see "Capabilities" of
 * `docs/remote-control-program/README.md`). A second connector of a state
 * needs the priority in the query, before the time of the observation.
 */
export const findNewestCurrentStates = (
  prisma: ApplicationContext["prisma"],
  filters: readonly CurrentStateFilter[],
) =>
  prisma.$queryRaw<CurrentStateRow[]>`
    SELECT DISTINCT ON ("ownerId", "capabilityId")
      "ownerId",
      "capabilityId",
      "capabilityVersion",
      "connectorId",
      "value",
      "gameEnvironment",
      "gameBuild",
      "observedAt",
      "receivedAt"
    FROM "RemoteControlProgramCurrentState"
    WHERE ${Prisma.join(
      filters.map(
        ({ capabilityId, ownerIds }) =>
          Prisma.sql`("capabilityId" = ${capabilityId} AND "ownerId" = ANY(${ownerIds}::text[]))`,
      ),
      " OR ",
    )}
    ORDER BY "ownerId", "capabilityId", "observedAt" DESC, "receivedAt" DESC
  `;

/**
 * A row of an older version of its capability. The relay accepts only the
 * current version, thus such a row is from before the release of the current
 * version, and its value is stale. It is expected after the release of a new
 * version, thus a read skips it without a warning.
 */
export const hasOlderCapabilityVersion = (
  row: Pick<CurrentStateRow, "capabilityId" | "capabilityVersion">,
) => {
  const capability = Object.values(CAPABILITY_CATALOG).find(
    ({ id }) => id === row.capabilityId,
  );
  return (
    capability !== undefined &&
    row.capabilityVersion >= 1 &&
    row.capabilityVersion < capability.version
  );
};

/**
 * Validates a row with the schema of the catalog. The parse fails for a row
 * of a different capability version (see `hasOlderCapabilityVersion`), or
 * for a row that the schema refuses.
 */
export const parseCurrentState = (
  row: CurrentStateRow,
): z.ZodSafeParseResult<CurrentState> =>
  currentStateSchema.safeParse({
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
