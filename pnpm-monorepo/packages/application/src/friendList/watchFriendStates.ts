import {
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
import { FRIEND_LIST_CAPABILITY_IDS } from "./friendListCapabilities.js";

const friendListCapabilityIds: readonly StateCapabilityId[] =
  FRIEND_LIST_CAPABILITY_IDS;

/** The type of the shared consumer client, thus it has all states */
const friendListCapabilityIdSchema = z
  .enum(STATE_CAPABILITY_IDS)
  .refine((capabilityId) => friendListCapabilityIds.includes(capabilityId));

export const watchFriendStatesInputSchema =
  watchCurrentStatesInputSchema.extend({
    capability_ids: z
      .array(friendListCapabilityIdSchema)
      .min(1)
      .max(FRIEND_LIST_CAPABILITY_IDS.length),
  });

export type WatchFriendStatesInput = z.output<
  typeof watchFriendStatesInputSchema
>;

/**
 * The one request of the consumer client of the open friend list: the
 * renewal of its watch leases when it is due, and the snapshot of the current
 * states of the citizens (see `watchCurrentStates()`)
 */
export const watchFriendStates = (
  context: ApplicationContext,
  actor: Actor,
  input: WatchFriendStatesInput,
) =>
  watchCurrentStates(context, actor, input, {
    updateIntervalMilliseconds: LIVE_UPDATE_INTERVALS.slowMilliseconds,
  });
