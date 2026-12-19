import {
  gameEnvironmentSchema,
  hasStateFieldHistory,
  STATE_CAPABILITY_IDS,
  stateFieldPathSchema,
  type ObservedTimeRange,
  type StateFieldHistoryRow,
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
  type TimeWindow,
  type VisibleTime,
} from "../access/visibleTimeFilters.js";
import {
  FieldHistoryOrder,
  findFieldHistoryGraphRows,
  findFieldHistoryRows,
  findFieldValuesAtStarts,
  findObservedTimeRanges,
  type VisibleFieldHistory,
} from "./fieldHistoryQueries.js";

/** Far above the sessions of a player in one year */
const MAXIMUM_PERIODS = 5_000;

/** A field without a value can have many rows. The graph then has the older part. */
const MAXIMUM_GRAPH_ROWS = 10_000;

export const stateFieldHistoryFieldSchema = z
  .object({
    owner_citizen_id: idSchema,
    capability_id: z.enum(STATE_CAPABILITY_IDS),
    field_path: stateFieldPathSchema,
    /**
     * Null gives only the rows without a game environment. Without it: the rows
     * of all game environments.
     */
    game_environment: gameEnvironmentSchema.nullable().optional(),
  })
  .refine(
    ({ capability_id, field_path }) =>
      hasStateFieldHistory(capability_id, field_path),
    { error: "The state has no history of this field", path: ["field_path"] },
  );

export type StateFieldHistoryField = z.output<
  typeof stateFieldHistoryFieldSchema
>;

/** The rows that a read selects. No selection changes a row (decision 44). */
export enum StateFieldHistorySelection {
  /** The oldest rows up to the limit */
  Oldest = "oldest",
  /** The newest rows up to the limit */
  Newest = "newest",
  /** The rows that a graph of a number needs. Needs a start of the range. */
  Graph = "graph",
}

export type StateFieldHistoryRowSelection =
  | {
      readonly kind:
        StateFieldHistorySelection.Oldest | StateFieldHistorySelection.Newest;
      readonly maximumRows: number;
    }
  | {
      readonly kind: StateFieldHistorySelection.Graph;
      readonly start: Date;
      readonly partCount: number;
    };

export interface StateFieldHistoryRange {
  /** The time of the observation. Without it: no limit. */
  readonly start?: Date | undefined;
  /** Exclusive */
  readonly end: Date;
}

export interface ReadStateFieldHistoryOutput {
  /**
   * The oldest row first. A value that continues from before the range has
   * a row at the start of the range.
   */
  readonly rows: readonly StateFieldHistoryRow[];
  /** The times in which the relay observed the game, for the gaps between them */
  readonly observedTimeRanges: readonly ObservedTimeRange[];
  /** True when the range has more rows than the selection permits */
  readonly isIncomplete: boolean;
  /** All times that the viewer can read, also outside of the range */
  readonly visibleTimes: readonly VisibleTime[];
}

/** The newest rows, with their periods: the older part of a period is missing */
const limitToNewestRows = (
  newestFirstRows: readonly StateFieldHistoryRow[],
  observedTimeRanges: readonly ObservedTimeRange[],
  maximumRows: number,
) => {
  const rows = newestFirstRows.slice(0, maximumRows).toReversed();
  const [oldestRow, ...newerRows] = rows;
  if (!oldestRow) return { rows, observedTimeRanges };

  const { observedAt } = oldestRow;
  return {
    rows: [{ ...oldestRow, isPeriodStart: true }, ...newerRows],
    observedTimeRanges: observedTimeRanges.flatMap(({ startedAt, endedAt }) =>
      endedAt < observedAt
        ? []
        : [
            {
              startedAt: startedAt < observedAt ? observedAt : startedAt,
              endedAt,
            },
          ],
    ),
  };
};

const selectRows = async (
  { prisma }: ApplicationContext,
  history: VisibleFieldHistory,
  end: Date,
  selection: StateFieldHistoryRowSelection,
): Promise<
  Pick<
    ReadStateFieldHistoryOutput,
    "rows" | "observedTimeRanges" | "isIncomplete"
  >
> => {
  const [valuesAtStarts, observedTimeRanges] = await Promise.all([
    findFieldValuesAtStarts(prisma, history),
    findObservedTimeRanges(prisma, history, MAXIMUM_PERIODS),
  ]);
  const addValuesAtStarts = (rows: readonly StateFieldHistoryRow[]) =>
    [...valuesAtStarts, ...rows].toSorted(
      (first, second) =>
        first.observedAt.getTime() - second.observedAt.getTime(),
    );

  switch (selection.kind) {
    case StateFieldHistorySelection.Oldest: {
      const rows = await findFieldHistoryRows(
        prisma,
        history,
        FieldHistoryOrder.OldestFirst,
        selection.maximumRows + 1,
      );
      return {
        rows: addValuesAtStarts(rows.slice(0, selection.maximumRows)),
        observedTimeRanges,
        isIncomplete: rows.length > selection.maximumRows,
      };
    }

    case StateFieldHistorySelection.Newest: {
      const rows = await findFieldHistoryRows(
        prisma,
        history,
        FieldHistoryOrder.NewestFirst,
        selection.maximumRows + 1,
      );
      return rows.length > selection.maximumRows
        ? {
            ...limitToNewestRows(
              rows,
              observedTimeRanges,
              selection.maximumRows,
            ),
            isIncomplete: true,
          }
        : {
            rows: addValuesAtStarts(rows.toReversed()),
            observedTimeRanges,
            isIncomplete: false,
          };
    }

    case StateFieldHistorySelection.Graph: {
      const rows = await findFieldHistoryGraphRows(
        prisma,
        history,
        { start: selection.start, end },
        { partCount: selection.partCount, limit: MAXIMUM_GRAPH_ROWS + 1 },
      );
      return {
        rows: addValuesAtStarts(rows.slice(0, MAXIMUM_GRAPH_ROWS)),
        observedTimeRanges,
        isIncomplete: rows.length > MAXIMUM_GRAPH_ROWS,
      };
    }

    default:
      throw new Error(
        `Unknown selection: ${JSON.stringify(selection satisfies never)}`,
      );
  }
};

/**
 * Reads the history of one field of a state of one owner: the rows in the
 * range that the viewer can read. The owner reads all own rows, a live grant
 * gives the rows of the live window, and a history grant gives the older
 * rows (decision 30). Without access, the read gives no rows. The read does
 * not change the rows: the consumer does this, and checks its own
 * permission.
 *
 * @throws ForbiddenError without a citizen, without
 * `remoteControlProgram;use`, for an admin who assumes the user, or when the
 * switch turned off the Remote Control Program (the message of
 * `RemoteControlProgramErrorMessage`)
 */
export const readStateFieldHistory = (
  context: ApplicationContext,
  actor: Actor,
  field: StateFieldHistoryField,
  range: StateFieldHistoryRange,
  selection: StateFieldHistoryRowSelection,
): Promise<ReadStateFieldHistoryOutput> =>
  withSpan(context, "readStateFieldHistory", async (span) => {
    const {
      owner_citizen_id: ownerCitizenId,
      capability_id: capabilityId,
      field_path: fieldPath,
      game_environment: gameEnvironment,
    } = stateFieldHistoryFieldSchema.parse(field);
    const { accessByOwnerCitizenId } = await loadReadAccessOfViewerToCapability(
      context,
      actor,
      { capabilityId, ownerCitizenIds: [ownerCitizenId] },
    );
    requireViewerReadAccess(accessByOwnerCitizenId);

    const now = context.now();
    const getVisibleTimes = (window: TimeWindow) =>
      createVisibleTimeFilters(accessByOwnerCitizenId, window, now).map(
        ({ time }) => time,
      );
    const visibleTimes = getVisibleTimes({});
    const times = getVisibleTimes(range);
    if (times.length === 0)
      return {
        rows: [],
        observedTimeRanges: [],
        isIncomplete: false,
        visibleTimes,
      };

    const selected = await selectRows(
      context,
      { ownerCitizenId, capabilityId, fieldPath, gameEnvironment, times },
      range.end,
      selection,
    );
    span.setAttributes({
      "remote_control_program.capability_id": capabilityId,
      "remote_control_program.field_path": fieldPath,
      "remote_control_program.history_row_count": selected.rows.length,
    });

    return { ...selected, visibleTimes };
  });
