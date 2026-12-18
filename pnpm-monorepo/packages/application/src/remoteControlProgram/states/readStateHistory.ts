import type {
  RemoteControlProgramGameSessionHistory,
  RemoteControlProgramLocationHistory,
  RemoteControlProgramPlayerStatusHistory,
  RemoteControlProgramWalletBalanceHistory,
} from "@sam-monorepo/database/client";
import {
  CapabilityId,
  gameEnvironmentSchema,
  MAXIMUM_WATCHED_OWNERS,
  STATE_CAPABILITY_IDS,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewerToCapability } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
import {
  createVisibleTimeFilters,
  type VisibleTimeFilter,
} from "../access/visibleTimeFilters.js";
import {
  encodeFeedEntryPosition,
  feedEntryPositionSchema,
  type FeedEntryPosition,
} from "../feeds/feedEntryPosition.js";
import {
  findChangedHistoryRowPositions,
  type HistoryRowPosition,
} from "./stateHistoryQueries.js";

/**
 * The upper limit of one page. A row of `player_status` version 3 has
 * approximately 130 columns, the flight settings and the list of the
 * weapons, thus 1,000 rows give a response of approximately 4 to 5 MB. The rows of the other states are
 * smaller. A session of 4 hours gives approximately 480 rows for each
 * capability and owner.
 */
export const MAXIMUM_STATE_HISTORY_ROWS_PER_READ = 1_000;

export const readStateHistoryInputSchema = z.object({
  capability_id: z.enum(STATE_CAPABILITY_IDS),
  /** The time of the observation. Without it: no limit. */
  start: z.date().optional(),
  /** Exclusive. Without it: no limit. */
  end: z.date().optional(),
  /**
   * Without the list: the viewer and all owners whose grants give access to
   * the viewer
   */
  owner_citizen_ids: z
    .array(idSchema)
    .min(1)
    .max(MAXIMUM_WATCHED_OWNERS)
    .optional(),
  /**
   * A value gives only the rows of this game environment, null only the rows
   * without a game environment. Without it: all rows.
   */
  game_environment: gameEnvironmentSchema.nullable().optional(),
  /**
   * True gives only the rows whose value differs from the previous row of the
   * same owner and game environment, and the first row of each owner and game
   * environment in the time window. Only the rows that the viewer can read
   * count. The columns of the context (for example the build number) are not
   * a part of the value.
   */
  changes_only: z.boolean().optional(),
  /** The `nextPageCursor` of the previous page. Absent for the first page. */
  page_cursor: feedEntryPositionSchema.optional(),
});

export type ReadStateHistoryInput = z.output<
  typeof readStateHistoryInputSchema
>;

/** The rows as the relay stored them, with their context (principle 13) */
export type StateHistoryRows =
  | {
      readonly capabilityId: typeof CapabilityId.PlayerStatus;
      readonly rows: RemoteControlProgramPlayerStatusHistory[];
    }
  | {
      readonly capabilityId: typeof CapabilityId.WalletBalance;
      readonly rows: RemoteControlProgramWalletBalanceHistory[];
    }
  | {
      readonly capabilityId: typeof CapabilityId.Location;
      readonly rows: RemoteControlProgramLocationHistory[];
    }
  | {
      readonly capabilityId: typeof CapabilityId.GameSession;
      readonly rows: RemoteControlProgramGameSessionHistory[];
    };

export type ReadStateHistoryOutput = StateHistoryRows & {
  /** Null after the last page */
  readonly nextPageCursor: string | null;
};

const toPage = <Row extends HistoryRowPosition>(rows: Row[]) => {
  const pageRows = rows.slice(0, MAXIMUM_STATE_HISTORY_ROWS_PER_READ);
  const lastRow = pageRows.at(-1);

  return {
    rows: pageRows,
    nextPageCursor:
      rows.length > MAXIMUM_STATE_HISTORY_ROWS_PER_READ && lastRow
        ? encodeFeedEntryPosition({ time: lastRow.observedAt, id: lastRow.id })
        : null,
  };
};

/** The visible rows of the input after the cursor */
const createVisibleRowsWhere = (
  filters: readonly VisibleTimeFilter[],
  gameEnvironment: string | null | undefined,
  pageCursor: FeedEntryPosition | undefined,
) => ({
  AND: [
    {
      OR: filters.map(({ ownerCitizenIds, time }) => ({
        ownerId: { in: ownerCitizenIds },
        observedAt: time,
      })),
    },
    { gameEnvironment },
    pageCursor
      ? {
          OR: [
            { observedAt: { gt: pageCursor.time } },
            { observedAt: pageCursor.time, id: { gt: pageCursor.id } },
          ],
        }
      : {},
  ],
});

/**
 * The changed rows of the page (see `findChangedHistoryRowPositions()`).
 * Null without a changed row.
 */
const createChangedRowsWhere = async (
  context: ApplicationContext,
  input: ReadStateHistoryInput,
  filters: readonly VisibleTimeFilter[],
) => {
  const positions = await findChangedHistoryRowPositions(context.prisma, {
    capabilityId: input.capability_id,
    filters,
    gameEnvironment: input.game_environment,
    pageCursor: input.page_cursor,
    limit: MAXIMUM_STATE_HISTORY_ROWS_PER_READ + 1,
  });
  const firstPosition = positions.at(0);
  const lastPosition = positions.at(-1);
  if (!firstPosition || !lastPosition) return null;

  // The time limits the read to the chunks of the hypertable of the page
  return {
    id: { in: positions.map(({ id }) => id) },
    observedAt: { gte: firstPosition.observedAt, lte: lastPosition.observedAt },
  };
};

/**
 * Reads the raw history of one state capability: the rows of the owners
 * whose data the viewer can read, in the order of the time of the
 * observation, one page after the other. The owner reads all own rows, a
 * live grant gives the rows of the live window, and a history grant gives
 * the older rows (decision 30). The access is loaded again for each page
 * (principle 5). The read does not aggregate or change the rows: the
 * consumer does this, and checks its own permission. The filters of the
 * game environment and of the changes only select rows (decision 44).
 *
 * @throws ForbiddenError without a citizen, without
 * `remoteControlProgram;use`, for an admin who assumes the user, or when the
 * switch turned off the Remote Control Program (the message of
 * `RemoteControlProgramErrorMessage`)
 */
export const readStateHistory = (
  context: ApplicationContext,
  actor: Actor,
  input: ReadStateHistoryInput,
): Promise<ReadStateHistoryOutput> =>
  withSpan(context, "readStateHistory", async (span) => {
    const { accessByOwnerCitizenId } = await loadReadAccessOfViewerToCapability(
      context,
      actor,
      {
        capabilityId: input.capability_id,
        ownerCitizenIds: input.owner_citizen_ids,
      },
    );
    requireViewerReadAccess(accessByOwnerCitizenId);

    const filters = createVisibleTimeFilters(
      accessByOwnerCitizenId,
      input,
      context.now(),
    );
    span.setAttribute("remote_control_program.filter_count", filters.length);
    span.setAttribute(
      "remote_control_program.changes_only",
      input.changes_only ?? false,
    );
    const emptyPage: ReadStateHistoryOutput = {
      capabilityId: input.capability_id,
      rows: [],
      nextPageCursor: null,
    };
    if (filters.length === 0) return emptyPage;

    const where = input.changes_only
      ? await createChangedRowsWhere(context, input, filters)
      : createVisibleRowsWhere(
          filters,
          input.game_environment,
          input.page_cursor,
        );
    if (!where) return emptyPage;

    const query = {
      where,
      // The id breaks the tie of two rows of the same moment
      orderBy: [{ observedAt: "asc" as const }, { id: "asc" as const }],
      take: MAXIMUM_STATE_HISTORY_ROWS_PER_READ + 1,
    };

    switch (input.capability_id) {
      case CapabilityId.PlayerStatus:
        return {
          capabilityId: input.capability_id,
          ...toPage(
            await context.prisma.remoteControlProgramPlayerStatusHistory.findMany(
              query,
            ),
          ),
        };

      case CapabilityId.WalletBalance:
        return {
          capabilityId: input.capability_id,
          ...toPage(
            await context.prisma.remoteControlProgramWalletBalanceHistory.findMany(
              query,
            ),
          ),
        };

      case CapabilityId.Location:
        return {
          capabilityId: input.capability_id,
          ...toPage(
            await context.prisma.remoteControlProgramLocationHistory.findMany(
              query,
            ),
          ),
        };

      case CapabilityId.GameSession:
        return {
          capabilityId: input.capability_id,
          ...toPage(
            await context.prisma.remoteControlProgramGameSessionHistory.findMany(
              query,
            ),
          ),
        };

      default:
        throw new Error(
          `Unknown state capability: ${input.capability_id satisfies never}`,
        );
    }
  });
