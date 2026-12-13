import { WikiPageEditability } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  type AccessGrant,
} from "@sam-monorepo/domain";

/** The cascades of the permission dialog that change the grants */
export interface WikiPageGrantCascades {
  readonly visibility: boolean;
  readonly editability: boolean;
  readonly admin: boolean;
}

/**
 * A cascade resets a tier of the descendants to INHERIT and lowers their
 * grants of that tier: each grantee keeps the levels of the other tiers. The
 * admin cascade turns Manage into Edit while the editability of the
 * descendant stays RESTRICTED, else into View (an Edit grant counts only
 * while the editability is RESTRICTED). The editability cascade turns Edit
 * into View. The visibility cascade removes the View grants: there is no
 * level below View.
 */
export const lowerCascadedWikiPageGrants = (
  grants: readonly AccessGrant[],
  cascades: WikiPageGrantCascades,
  editabilityAfter: WikiPageEditability,
): AccessGrant[] =>
  grants.flatMap(({ grantee, level }) => {
    let loweredLevel: AccessLevel | null = level;
    if (cascades.admin && loweredLevel === AccessLevel.Manage)
      loweredLevel =
        editabilityAfter === WikiPageEditability.RESTRICTED
          ? AccessLevel.Edit
          : AccessLevel.View;
    if (cascades.editability && loweredLevel === AccessLevel.Edit)
      loweredLevel = AccessLevel.View;
    if (cascades.visibility && loweredLevel === AccessLevel.View)
      loweredLevel = null;

    return loweredLevel === null ? [] : [{ grantee, level: loweredLevel }];
  });

/**
 * What the permission dialog does to the grants of the page and of its
 * descendants. The use case computes it once from the loaded pages; the
 * write applies it to the grants that it reads after the lock, and the
 * system log shows the result.
 */
export interface WikiPageGrantsPlan {
  readonly pageId: string;
  /** The grants of the dialog, which replace the grants of the page */
  readonly pageGrants: readonly AccessGrant[];
  readonly cascades: WikiPageGrantCascades;
  /**
   * The descendants that are not in the trash, with their editability after
   * the update. Empty without a cascade of the grants.
   */
  readonly cascadedEditabilities: ReadonlyMap<string, WikiPageEditability>;
  /**
   * The roles that lose their grant on a descendant, because they cannot
   * read the page above it after the update (see
   * `collectWikiPageRolePrunes()`)
   */
  readonly prunedRoleIds: ReadonlyMap<string, ReadonlySet<string>>;
}

export const hasWikiPageGrantCascade = ({
  visibility,
  editability,
  admin,
}: WikiPageGrantCascades) => visibility || editability || admin;

/** The grants of a page of the plan after the update */
export const applyWikiPageGrantsPlan = (
  plan: WikiPageGrantsPlan,
  pageId: string,
  grants: readonly AccessGrant[],
): AccessGrant[] => {
  if (pageId === plan.pageId) return [...plan.pageGrants];

  const editabilityAfter = plan.cascadedEditabilities.get(pageId);
  const cascadedGrants =
    editabilityAfter === undefined
      ? [...grants]
      : lowerCascadedWikiPageGrants(grants, plan.cascades, editabilityAfter);
  const prunedRoleIds = plan.prunedRoleIds.get(pageId);
  if (!prunedRoleIds) return cascadedGrants;

  return cascadedGrants.filter(
    ({ grantee }) =>
      grantee.kind !== AccessGranteeKind.Role ||
      !prunedRoleIds.has(grantee.roleId),
  );
};
