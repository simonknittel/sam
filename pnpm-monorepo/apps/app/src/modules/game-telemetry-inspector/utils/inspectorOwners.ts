import { findListedOwner } from "@/modules/remote-control-program/utils/listedOwners";
import type { RouterOutputs } from "@/trpc/react";
import { GAME_ACTION_NAMES, STATE_CAPABILITY_IDS } from "@sam-monorepo/domain";

export type InspectorOwners =
  RouterOutputs["gameTelemetryInspector"]["listOwners"];

export type InspectorOwner = InspectorOwners["owners"][number];

/** The text of an owner in the selection */
export const getOwnerLabel = (owner: InspectorOwner, name: string) =>
  owner.liveCapabilityIds.length > 0 ? name : `${name} (nur Aktionen)`;

/**
 * The viewer sees all own data and requests all own actions (see
 * `findListedOwner()`)
 */
export const findInspectorOwner = (
  owners: InspectorOwners,
  citizenId: string,
) =>
  findListedOwner(owners, citizenId, {
    citizen: owners.viewer,
    liveCapabilityIds: [...STATE_CAPABILITY_IDS],
    actionNames: [...GAME_ACTION_NAMES],
  });
