import { LIVE_UPDATE_INTERVALS } from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  requireRemoteControlProgramUse,
  watchCurrentStates,
  watchCurrentStatesInputSchema,
  type WatchCurrentStatesOutput,
} from "../remoteControlProgram/index.js";

/**
 * Without an owner: this watch reads only the own data of the viewer. The
 * group widgets watch other citizens with `watchGameMfdGroupStates()`.
 */
export const watchGameMfdStatesInputSchema = watchCurrentStatesInputSchema.omit(
  { owner_citizen_ids: true },
);

export type WatchGameMfdStatesInput = z.output<
  typeof watchGameMfdStatesInputSchema
>;

/**
 * The one request of the consumer client of the Game MFD: the renewal of its
 * watch leases when it is due, and the snapshot of the current states of the
 * actor (see `watchCurrentStates()`). The states do not depend on the
 * dashboard, thus it needs no dashboard.
 *
 * @throws ForbiddenError the errors of `watchCurrentStates()`
 */
export const watchGameMfdStates = async (
  context: ApplicationContext,
  actor: Actor,
  input: WatchGameMfdStatesInput,
): Promise<WatchCurrentStatesOutput> =>
  watchCurrentStates(
    context,
    actor,
    {
      ...input,
      owner_citizen_ids: [requireRemoteControlProgramUse(actor).id],
    },
    { updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.fastMilliseconds },
  );
