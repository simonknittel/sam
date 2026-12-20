import {
  CapabilityId,
  LIVE_UPDATE_INTERVALS,
  STATE_CAPABILITY_IDS,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  watchCurrentStates,
  watchCurrentStatesInputSchema,
} from "../remoteControlProgram/index.js";

/**
 * The use case of the lineup status, a consumer of the states of the Remote
 * Control Program (see "Lineup status" of
 * `docs/architecture/remote-control-program/README.md`). The lineup status has no
 * permission of its own: the use cases of the Remote Control Program apply
 * its switch, its permission and the grants. The lineup status reads only
 * its own capabilities.
 */

const LINEUP_LIVE_STATUS_CAPABILITY_IDS: readonly StateCapabilityId[] = [
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
  CapabilityId.GameSession,
];

const lineupCapabilityIdSchema = z
  .enum(STATE_CAPABILITY_IDS)
  .refine((capabilityId) =>
    LINEUP_LIVE_STATUS_CAPABILITY_IDS.includes(capabilityId),
  );

export const watchLineupLiveStatusInputSchema =
  watchCurrentStatesInputSchema.extend({
    capability_ids: z
      .array(lineupCapabilityIdSchema)
      .min(1)
      .max(LINEUP_LIVE_STATUS_CAPABILITY_IDS.length),
  });

export type WatchLineupLiveStatusInput = z.output<
  typeof watchLineupLiveStatusInputSchema
>;

/**
 * The one request of the consumer client of the lineup status: the renewal
 * of its watch leases when it is due, and the snapshot of the current states
 * (see `watchCurrentStates()`)
 */
export const watchLineupLiveStatus = (
  context: ApplicationContext,
  actor: Actor,
  input: WatchLineupLiveStatusInput,
) =>
  watchCurrentStates(context, actor, input, {
    updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.slowMilliseconds,
  });
