import { getAccessManagers } from "@sam-monorepo/domain";
import type { CitizenReferenceRow } from "../citizenReference.js";
import { toAccessGrants, type AccessGrantRow } from "./accessGrantRows.js";

export type AccessGrantRowWithCitizen = AccessGrantRow & {
  readonly granteeCitizen: CitizenReferenceRow | null;
};

/** The managers field of an event or a task, for the pages */
export interface AccessManagerRows {
  readonly roleIds: string[];
  readonly citizens: CitizenReferenceRow[];
}

/**
 * The roles and the citizens of the Manage grants, without the owner: the
 * owner field shows the owner
 */
export const toAccessManagerRows = (
  accessGrants: readonly AccessGrantRowWithCitizen[],
  ownerId: string | null,
): AccessManagerRows => {
  const { roleIds, citizenIds } = getAccessManagers(
    toAccessGrants(accessGrants),
  );
  const managerIds = new Set(citizenIds);
  if (ownerId !== null) managerIds.delete(ownerId);

  return {
    roleIds: [...roleIds],
    citizens: accessGrants.flatMap(({ granteeCitizen }) =>
      granteeCitizen && managerIds.has(granteeCitizen.id)
        ? [granteeCitizen]
        : [],
    ),
  };
};
