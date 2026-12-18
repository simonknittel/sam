import type { RouterOutputs } from "@/trpc/react";
import { STATE_CAPABILITY_IDS } from "@sam-monorepo/domain";

export type InspectorOwners =
  RouterOutputs["gameTelemetryInspector"]["listOwners"];

export type InspectorOwner = InspectorOwners["owners"][number];

/**
 * The listed owner of the citizen id: the viewer, who sees all own data and
 * requests all own actions, or an owner who shares with the viewer.
 * Undefined for a different citizen, for example from a link to a citizen
 * who does not share any more.
 */
export const findListedOwner = (
  owners: InspectorOwners,
  citizenId: string,
): InspectorOwner | undefined => {
  if (citizenId === owners.viewer.id)
    return {
      citizen: owners.viewer,
      liveCapabilityIds: [...STATE_CAPABILITY_IDS],
      canRequestActions: true,
    };

  return owners.owners.find(({ citizen }) => citizen.id === citizenId);
};
