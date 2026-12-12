import { EventVisibility } from "@sam-monorepo/database/browser";
import {
  mergeAccessGrants,
  toRoleAccessGrants,
  type AccessGrant,
} from "./accessGrant.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";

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
  mergeAccessGrants([
    ...(visibility === EventVisibility.PUBLIC
      ? [
          {
            grantee: { kind: AccessGranteeKind.Everyone },
            level: AccessLevel.View,
          } as const,
        ]
      : []),
    ...toRoleAccessGrants(visibilityRoleIds, AccessLevel.View),
  ]);
