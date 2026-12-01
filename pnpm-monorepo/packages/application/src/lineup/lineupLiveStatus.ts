import {
  CapabilityId,
  STATE_CAPABILITY_IDS,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  readCurrentStates,
  readCurrentStatesInputSchema,
  renewWatchLease,
  renewWatchLeaseInputSchema,
} from "../remoteControlProgram/index.js";

/**
 * The use cases of the lineup status, a consumer of the states of the Remote
 * Control Program (see "Lineup status" of
 * `docs/remote-control-program/README.md`). The lineup status has no
 * permission of its own: the use cases of the Remote Control Program apply
 * its switch, its permission and the grants. The lineup status reads only
 * its own capabilities.
 */

const LINEUP_LIVE_STATUS_CAPABILITY_IDS: readonly StateCapabilityId[] = [
  CapabilityId.PlayerVitals,
  CapabilityId.ShipStatus,
];

const lineupCapabilityIdSchema = z
  .enum(STATE_CAPABILITY_IDS)
  .refine((capabilityId) =>
    LINEUP_LIVE_STATUS_CAPABILITY_IDS.includes(capabilityId),
  );

export const readLineupLiveStatusInputSchema =
  readCurrentStatesInputSchema.extend({
    capability_ids: z
      .array(lineupCapabilityIdSchema)
      .min(1)
      .max(LINEUP_LIVE_STATUS_CAPABILITY_IDS.length),
  });

export type ReadLineupLiveStatusInput = z.output<
  typeof readLineupLiveStatusInputSchema
>;

/** The snapshot of the current states (see `readCurrentStates()`) */
export const readLineupLiveStatus = (
  context: ApplicationContext,
  actor: Actor,
  input: ReadLineupLiveStatusInput,
) => readCurrentStates(context, actor, input);

export const renewLineupWatchLeaseInputSchema =
  renewWatchLeaseInputSchema.extend({
    capability_id: lineupCapabilityIdSchema,
  });

export type RenewLineupWatchLeaseInput = z.output<
  typeof renewLineupWatchLeaseInputSchema
>;

/** The watch lease of one state (see `renewWatchLease()`) */
export const renewLineupWatchLease = (
  context: ApplicationContext,
  actor: Actor,
  input: RenewLineupWatchLeaseInput,
) => renewWatchLease(context, actor, input);
