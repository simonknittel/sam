import { WikiPageVisibility } from "@sam-monorepo/database/browser";
import { isEveryoneGrant, type AccessGrant } from "../access/accessGrant.js";
import { AccessGranteeKind } from "../access/accessGrantee.js";
import { AccessLevel } from "../access/accessLevel.js";

/**
 * The visibility of the permission dialog of a page of the global wiki.
 * Public is the visibility RESTRICTED with an "everyone" View grant, which
 * only a top-level page can have.
 */
export enum WikiPageVisibilityChoice {
  Inherit = "INHERIT",
  Public = "PUBLIC",
  Restricted = "RESTRICTED",
}

export const getWikiPageVisibilityChoice = (page: {
  readonly visibility: WikiPageVisibility;
  readonly grants: readonly AccessGrant[];
}): WikiPageVisibilityChoice => {
  switch (page.visibility) {
    case WikiPageVisibility.INHERIT:
      return WikiPageVisibilityChoice.Inherit;
    case WikiPageVisibility.RESTRICTED:
      return page.grants.some(isEveryoneGrant)
        ? WikiPageVisibilityChoice.Public
        : WikiPageVisibilityChoice.Restricted;
    default:
      throw new Error(`Unknown visibility: ${page.visibility satisfies never}`);
  }
};

/**
 * The visibility and the grants of a choice of the dialog. The grants of the
 * lists of the dialog have no "everyone" grant.
 */
export const toWikiPageAccessOfChoice = (
  choice: WikiPageVisibilityChoice,
  grants: readonly AccessGrant[],
): { visibility: WikiPageVisibility; grants: AccessGrant[] } => {
  switch (choice) {
    case WikiPageVisibilityChoice.Inherit:
      return { visibility: WikiPageVisibility.INHERIT, grants: [...grants] };
    case WikiPageVisibilityChoice.Public:
      return {
        visibility: WikiPageVisibility.RESTRICTED,
        grants: [
          {
            grantee: { kind: AccessGranteeKind.Everyone },
            level: AccessLevel.View,
          },
          ...grants,
        ],
      };
    case WikiPageVisibilityChoice.Restricted:
      return { visibility: WikiPageVisibility.RESTRICTED, grants: [...grants] };
    default:
      throw new Error(`Unknown visibility choice: ${choice satisfies never}`);
  }
};
