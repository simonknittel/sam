import { STATE_CAPABILITY_IDS, type CapabilityId } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";

const stateCapabilityIds: ReadonlySet<CapabilityId> = new Set(
  STATE_CAPABILITY_IDS,
);

/**
 * Tells the relay service that the viewer has a new, a wider or an ended
 * watch lease for a state, thus the live lane of the owners starts and stops
 * at once, and a new consumer gets the full states. A feed has no live lane.
 * Without this signal (for example after a failed request), the relay service
 * finds the change at the next upload of the owner.
 */
export const signalWatchLeaseChange = async (
  { relay }: Pick<ApplicationContext, "relay">,
  viewerCitizenId: string,
  capabilityIds: readonly CapabilityId[],
) => {
  if (
    capabilityIds.some((capabilityId) => stateCapabilityIds.has(capabilityId))
  )
    await relay?.notifyWatchLeaseChange(viewerCitizenId);
};
