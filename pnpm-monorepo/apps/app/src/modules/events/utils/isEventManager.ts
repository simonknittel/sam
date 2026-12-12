import { getRequestActor } from "@/modules/application";
import {
  isEventManager as isActorEventManager,
  type EventMembershipRow,
} from "@sam-monorepo/application";

export const isEventManager = async (event: EventMembershipRow) =>
  isActorEventManager(await getRequestActor(), event);
