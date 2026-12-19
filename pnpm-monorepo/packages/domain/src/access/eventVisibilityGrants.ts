import { EventVisibility } from "@sam-monorepo/database/browser";
import { toViewAccessGrants, type AccessGrant } from "./accessGrant.js";

/**
 * PUBLIC becomes an "everyone" View grant, each role a View grant: the
 * visibility of the inputs of an event and the prefill of an event template.
 * The roles of a public event stay as grants: they take effect when the
 * event becomes restricted.
 */
export const mapEventVisibilityToGrants = (
  visibility: EventVisibility,
  visibilityRoleIds: readonly string[],
): AccessGrant[] =>
  toViewAccessGrants({
    isEveryone: visibility === EventVisibility.PUBLIC,
    roleIds: visibilityRoleIds,
    citizenIds: [],
  });
