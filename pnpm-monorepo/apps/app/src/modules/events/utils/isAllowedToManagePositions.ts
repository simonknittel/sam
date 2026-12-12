import { getRequestActor } from "@/modules/application";
import {
  isAllowedToManagePositions as isActorAllowedToManagePositions,
  type EventMembershipRow,
} from "@sam-monorepo/application";

export const isAllowedToManagePositions = async (event: EventMembershipRow) =>
  isActorAllowedToManagePositions(await getRequestActor(), event);
