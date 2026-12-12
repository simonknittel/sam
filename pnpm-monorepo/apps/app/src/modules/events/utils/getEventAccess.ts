import { getRequestActor } from "@/modules/application";
import {
  resolveEventAccess,
  type EventMembershipRow,
} from "@sam-monorepo/application";

/** What the user may do with the managers and the owner of the event */
export const getEventAccess = async (event: EventMembershipRow) =>
  resolveEventAccess(await getRequestActor(), event);
