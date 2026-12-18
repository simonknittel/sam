import { CapabilityId, type StateCapabilityId } from "@sam-monorepo/domain";

/** The friend list shows no wallet balance, thus it does not read it */
export const FRIEND_LIST_CAPABILITY_IDS = [
  CapabilityId.PlayerStatus,
  CapabilityId.Location,
  CapabilityId.GameSession,
] as const satisfies readonly StateCapabilityId[];
