import { WikiPageVisibility } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  type AccessGrant,
} from "@sam-monorepo/domain";

/**
 * Until the contract migration of the access, the visibility PUBLIC of a
 * top-level page is its "everyone" View grant, and the database stores no
 * "everyone" grant of a wiki page (see the decision log of the plan, phase
 * 2). The access reads PUBLIC as such a grant, and an "everyone" grant saves
 * as PUBLIC. The contract migration changes only these functions.
 */

const EVERYONE_VIEW_GRANT: AccessGrant = {
  grantee: { kind: AccessGranteeKind.Everyone },
  level: AccessLevel.View,
};

export const isEveryoneGrant = ({ grantee }: AccessGrant) =>
  grantee.kind === AccessGranteeKind.Everyone;

/** The grants of a page with the visibility PUBLIC as an "everyone" grant */
export const getWikiPageGrantsWithEveryone = (page: {
  readonly visibility: WikiPageVisibility;
  readonly grants: readonly AccessGrant[];
}): AccessGrant[] =>
  page.visibility === WikiPageVisibility.PUBLIC
    ? [
        EVERYONE_VIEW_GRANT,
        ...page.grants.filter((grant) => !isEveryoneGrant(grant)),
      ]
    : [...page.grants];

/**
 * The visibility and the grants that the database stores: PUBLIC for an
 * "everyone" grant. Without an "everyone" grant, a PUBLIC page becomes
 * RESTRICTED; the other visibilities stay.
 */
export const toStoredWikiPageAccess = (
  visibility: WikiPageVisibility,
  grants: readonly AccessGrant[],
): { visibility: WikiPageVisibility; grants: AccessGrant[] } => {
  if (grants.some(isEveryoneGrant))
    return {
      visibility: WikiPageVisibility.PUBLIC,
      grants: grants.filter((grant) => !isEveryoneGrant(grant)),
    };

  return {
    visibility:
      visibility === WikiPageVisibility.PUBLIC
        ? WikiPageVisibility.RESTRICTED
        : visibility,
    grants: [...grants],
  };
};
