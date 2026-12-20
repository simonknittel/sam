import {
  runtimeIdSchema,
  WatchLeaseRenewal,
  type CurrentStatesSnapshot,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ConflictError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { renewWatchLeases } from "../grants/renewWatchLease.js";
import type { WatchLeases } from "../grants/watchLease.js";
import {
  readCurrentStates,
  readCurrentStatesInputSchema,
} from "./readCurrentStates.js";

export const watchCurrentStatesInputSchema =
  readCurrentStatesInputSchema.extend({
    /**
     * A random id that the consumer makes when it opens and keeps while it
     * is open (see `renewWatchLeaseInputSchema`)
     */
    consumer_id: runtimeIdSchema,
    /**
     * True when the renewal of the leases is due: the first request, a
     * change of the owners or the capabilities, a failed request, or
     * `WatchLeases.renewalIntervalMilliseconds` after the last renewal
     */
    renew_lease: z.boolean(),
  });

export type WatchCurrentStatesInput = z.output<
  typeof watchCurrentStatesInputSchema
>;

/** Each control UI has its own interval. It is not an input of the browser. */
export interface WatchCurrentStatesOptions {
  /** One of `LIVE_UPDATE_INTERVALS` */
  readonly updateIntervalMilliseconds: number;
}

export type WatchLeaseRenewalResult =
  | { readonly status: WatchLeaseRenewal.Renewed; readonly lease: WatchLeases }
  | {
      readonly status:
        | WatchLeaseRenewal.NotRequested
        | WatchLeaseRenewal.WithoutRelay
        | WatchLeaseRenewal.TooManyLeases;
    };

export interface WatchCurrentStatesOutput extends CurrentStatesSnapshot {
  readonly renewal: WatchLeaseRenewalResult;
}

const renewIfRequested = async (
  context: ApplicationContext,
  actor: Actor,
  input: WatchCurrentStatesInput,
  { updateIntervalMilliseconds }: WatchCurrentStatesOptions,
): Promise<WatchLeaseRenewalResult> => {
  if (!input.renew_lease) return { status: WatchLeaseRenewal.NotRequested };
  // No value arrives through the relay, thus a lease has no effect
  if (context.relay === null) return { status: WatchLeaseRenewal.WithoutRelay };

  try {
    return {
      status: WatchLeaseRenewal.Renewed,
      lease: await renewWatchLeases(context, actor, {
        consumerId: input.consumer_id,
        capabilityIds: input.capability_ids,
        ownerCitizenIds: input.owner_citizen_ids,
        updateIntervalMilliseconds,
      }),
    };
  } catch (error) {
    // The snapshot still works: the consumer reads the new values at the short interval
    if (error instanceof ConflictError)
      return { status: WatchLeaseRenewal.TooManyLeases };

    throw error;
  }
};

/**
 * The one request of a consumer client of the states, for example the
 * lineup status (see "Delivery to the consumers" of
 * `docs/architecture/remote-control-program/README.md`): it renews the watch leases of
 * the consumer for all capabilities when the consumer asks for it
 * (`renewWatchLeases()`), and then reads the snapshot
 * (`readCurrentStates()`). The leases come first, thus no value falls
 * between the snapshot and the first delivery.
 *
 * @throws ForbiddenError for the errors of `renewWatchLeases()` and
 * `readCurrentStates()`
 */
export const watchCurrentStates = (
  context: ApplicationContext,
  actor: Actor,
  input: WatchCurrentStatesInput,
  options: WatchCurrentStatesOptions,
): Promise<WatchCurrentStatesOutput> =>
  withSpan(context, "watchCurrentStates", async (span) => {
    const renewal = await renewIfRequested(context, actor, input, options);
    span.setAttribute("remote_control_program.lease_renewal", renewal.status);

    return { renewal, ...(await readCurrentStates(context, actor, input)) };
  });
