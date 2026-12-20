import { LIVE_UPDATE_INTERVALS } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import {
  watchCurrentStates,
  watchCurrentStatesInputSchema,
} from "../remoteControlProgram/index.js";

/** The Inspector shows the states of one citizen at a time */
export const watchGameTelemetryInspectorStatesInputSchema =
  watchCurrentStatesInputSchema.extend({
    owner_citizen_ids: z.array(idSchema).min(1).max(1),
  });

export type WatchGameTelemetryInspectorStatesInput = z.output<
  typeof watchGameTelemetryInspectorStatesInputSchema
>;

/**
 * The one request of the consumer client of the Game Telemetry Inspector:
 * the renewal of its watch leases when it is due, and the snapshot of the
 * current states of the selected citizen (see `watchCurrentStates()`). The
 * Inspector reads all states of the Game Telemetry.
 */
export const watchGameTelemetryInspectorStates = (
  context: ApplicationContext,
  actor: Actor,
  input: WatchGameTelemetryInspectorStatesInput,
) =>
  watchCurrentStates(context, actor, input, {
    updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.slowMilliseconds,
  });
