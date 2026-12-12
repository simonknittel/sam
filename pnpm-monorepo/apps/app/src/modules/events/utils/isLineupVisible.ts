import { getRequestActor } from "@/modules/application";
import {
  isLineupVisible as isLineupVisibleForActor,
  type EventDetails,
  type EventMembershipRow,
} from "@sam-monorepo/application";

export const isLineupVisible = async (
  event: EventMembershipRow &
    Pick<EventDetails, "lineupEnabled" | "participationEnabled">,
) => isLineupVisibleForActor(await getRequestActor(), event);
