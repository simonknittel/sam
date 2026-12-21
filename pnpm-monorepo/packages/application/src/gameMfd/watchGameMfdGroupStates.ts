import { LIVE_UPDATE_INTERVALS } from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  watchCurrentStates,
  watchCurrentStatesInputSchema,
  type WatchCurrentStatesOutput,
} from "../remoteControlProgram/index.js";

/**
 * The citizens whom the group widgets of the open page show and the states
 * of their cells. The own watch already has the viewer.
 */
export const watchGameMfdGroupStatesInputSchema = watchCurrentStatesInputSchema;

export type WatchGameMfdGroupStatesInput = z.output<
  typeof watchGameMfdGroupStatesInputSchema
>;

/**
 * The one request of the consumer client of the group widgets of the Game
 * MFD: the renewal of its watch leases when it is due, and the snapshot of
 * the current states of the shown citizens (see `watchCurrentStates()`). The
 * grants filter each read and each delivery. The group widgets get the fast
 * interval of the own states.
 *
 * @throws ForbiddenError the errors of `watchCurrentStates()`
 */
export const watchGameMfdGroupStates = (
  context: ApplicationContext,
  actor: Actor,
  input: WatchGameMfdGroupStatesInput,
): Promise<WatchCurrentStatesOutput> =>
  watchCurrentStates(context, actor, input, {
    updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.fastMilliseconds,
  });
