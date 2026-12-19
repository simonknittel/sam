import {
  createStateFieldSteps,
  DEFAULT_FIELD_HISTORY_RANGE,
  FieldHistoryRange,
  getFieldHistoryRangeStart,
  getLiveWindowStart,
  getStateFieldDefinition,
  isGraphFieldKind,
  listFieldHistoryRanges,
  type StateFieldStep,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  readStateFieldHistory,
  stateFieldHistoryFieldSchema,
  StateFieldHistorySelection,
} from "../remoteControlProgram/index.js";
import { withSpan } from "../withSpan.js";

/**
 * The popover is approximately 400 pixels wide. Each part gives a maximum of
 * 4 rows.
 */
const GRAPH_PART_COUNT = 200;

/** The list in the popover shows the newest changes */
const MAXIMUM_LISTED_CHANGES = 200;

export const readGameTelemetryFieldHistoryInputSchema = z.object({
  field: stateFieldHistoryFieldSchema,
  range: z.enum(FieldHistoryRange),
});

export type ReadGameTelemetryFieldHistoryInput = z.output<
  typeof readGameTelemetryFieldHistoryInputSchema
>;

export interface GameTelemetryFieldHistoryStep extends StateFieldStep {
  /**
   * True for a value from before the time that the viewer can read: the time
   * of its change is not known
   */
  readonly isContinued: boolean;
}

export interface GameTelemetryFieldHistory {
  /**
   * The range of the steps: the default range when the viewer has no data in
   * the requested range
   */
  readonly range: FieldHistoryRange;
  /** The ranges in which the viewer can read data */
  readonly ranges: readonly FieldHistoryRange[];
  readonly start: Date;
  /** The time of the read */
  readonly end: Date;
  /** The oldest step first. Empty without data in the range. */
  readonly steps: readonly GameTelemetryFieldHistoryStep[];
  /** True when the list has only the newest changes of the range */
  readonly isIncomplete: boolean;
}

/**
 * The history of one field of the Game Telemetry of one owner, for the
 * popover of the Game Telemetry Inspector: the steps of a graph for a number,
 * else the newest changes. Only the data that the grants give to the viewer
 * (see `readStateFieldHistory()`).
 *
 * @throws ForbiddenError the errors of `readStateFieldHistory()`
 */
export const readGameTelemetryFieldHistory = (
  context: ApplicationContext,
  actor: Actor,
  { field, range }: ReadGameTelemetryFieldHistoryInput,
): Promise<GameTelemetryFieldHistory> =>
  withSpan(context, "readGameTelemetryFieldHistory", async () => {
    const definition = getStateFieldDefinition(
      field.capability_id,
      field.field_path,
    );
    if (!definition) throw new Error("The state does not have this field");

    const end = context.now();
    const start = getFieldHistoryRangeStart(range, end);
    const { rows, observedTimeRanges, isIncomplete, visibleTimes } =
      await readStateFieldHistory(
        context,
        actor,
        field,
        { start, end },
        isGraphFieldKind(definition.kind)
          ? {
              kind: StateFieldHistorySelection.Graph,
              start,
              partCount: GRAPH_PART_COUNT,
            }
          : {
              kind: StateFieldHistorySelection.Newest,
              maximumRows: MAXIMUM_LISTED_CHANGES,
            },
      );
    const liveWindowStart = getLiveWindowStart(end);
    const ranges = listFieldHistoryRanges(
      visibleTimes.some(
        ({ gte }) => gte === undefined || gte < liveWindowStart,
      ),
    );
    if (!ranges.includes(range))
      return readGameTelemetryFieldHistory(context, actor, {
        field,
        range: DEFAULT_FIELD_HISTORY_RANGE,
      });

    const visibleStarts = new Set(
      [start, ...visibleTimes.map(({ gte }) => gte)].map((time) =>
        time?.getTime(),
      ),
    );

    return {
      range,
      ranges,
      start,
      end,
      steps: createStateFieldSteps(observedTimeRanges, rows, end).map(
        (step) => ({
          ...step,
          isContinued:
            step.value !== null && visibleStarts.has(step.time.getTime()),
        }),
      ),
      isIncomplete,
    };
  });
