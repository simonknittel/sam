import type {
  RemoteControlProgramPlayerVitalsHistory,
  RemoteControlProgramShipStatusHistory,
  RemoteControlProgramWalletBalanceHistory,
} from "@sam-monorepo/database/client";
import {
  CapabilityId,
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
import { createVisibleTimeFilters } from "../access/visibleTimeFilters.js";
import {
  encodeFeedEntryPosition,
  feedEntryPositionSchema,
} from "../feeds/feedEntryPosition.js";

/**
 * The upper limit of one page. A history row has approximately 20 columns,
 * thus 1,000 rows keep a response below 1 MB. A session of 4 hours gives
 * approximately 480 rows for each capability and owner.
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
  /** The `nextPageCursor` of the previous page. Absent for the first page. */
  page_cursor: feedEntryPositionSchema.optional(),
});

export type ReadStateHistoryInput = z.output<
  typeof readStateHistoryInputSchema
>;

/** The rows as the relay stored them, with their context (principle 13) */
export type StateHistoryRows =
  | {
      readonly capabilityId: typeof CapabilityId.PlayerVitals;
      readonly rows: RemoteControlProgramPlayerVitalsHistory[];
    }
  | {
      readonly capabilityId: typeof CapabilityId.ShipStatus;
      readonly rows: RemoteControlProgramShipStatusHistory[];
    }
  | {
      readonly capabilityId: typeof CapabilityId.WalletBalance;
      readonly rows: RemoteControlProgramWalletBalanceHistory[];
    };

export type ReadStateHistoryOutput = StateHistoryRows & {
  /** Null after the last page */
  readonly nextPageCursor: string | null;
};

interface HistoryRowPosition {
  readonly id: string;
  readonly observedAt: Date;
}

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

/**
 * Reads the raw history of one state capability: the rows of the owners
 * whose data the viewer can read, in the order of the time of the
 * observation, one page after the other. The owner reads all own rows, a
 * live grant gives the rows of the live window, and a history grant gives
 * the older rows (decision 30). The access is loaded again for each page
 * (principle 5). The read does not aggregate or change the rows: the
 * consumer does this, and checks its own permission.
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
    if (filters.length === 0)
      return {
        capabilityId: input.capability_id,
        rows: [],
        nextPageCursor: null,
      };

    const pageCursor = input.page_cursor;
    const query = {
      where: {
        AND: [
          {
            OR: filters.map(({ ownerCitizenIds, time }) => ({
              ownerId: { in: ownerCitizenIds },
              observedAt: time,
            })),
          },
          pageCursor
            ? {
                OR: [
                  { observedAt: { gt: pageCursor.time } },
                  { observedAt: pageCursor.time, id: { gt: pageCursor.id } },
                ],
              }
            : {},
        ],
      },
      // The id breaks the tie of two rows of the same moment
      orderBy: [{ observedAt: "asc" as const }, { id: "asc" as const }],
      take: MAXIMUM_STATE_HISTORY_ROWS_PER_READ + 1,
    };

    switch (input.capability_id) {
      case CapabilityId.PlayerVitals:
        return {
          capabilityId: input.capability_id,
          ...toPage(
            await context.prisma.remoteControlProgramPlayerVitalsHistory.findMany(
              query,
            ),
          ),
        };

      case CapabilityId.ShipStatus:
        return {
          capabilityId: input.capability_id,
          ...toPage(
            await context.prisma.remoteControlProgramShipStatusHistory.findMany(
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

      default:
        throw new Error(
          `Unknown state capability: ${input.capability_id satisfies never}`,
        );
    }
  });
