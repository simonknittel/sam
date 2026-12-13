import { AccessGrantLevel } from "@sam-monorepo/database/client";
import { getAccessManagers } from "@sam-monorepo/domain";
import type { CitizenReferenceRow } from "../citizenReference.js";
import {
  getAccessOwnerId,
  toAccessGrants,
  type AccessGrantRow,
} from "./accessGrantRows.js";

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
 * owner field shows the owner (see `getAccessOwner()`)
 */
export const toAccessManagerRows = (
  accessGrants: readonly AccessGrantRowWithCitizen[],
): AccessManagerRows => {
  const ownerId = getAccessOwnerId(accessGrants);

  return {
    roleIds: [...getAccessManagers(toAccessGrants(accessGrants)).roleIds],
    citizens: accessGrants.flatMap(({ granteeCitizen, level }) =>
      granteeCitizen &&
      level === AccessGrantLevel.manage &&
      granteeCitizen.id !== ownerId
        ? [granteeCitizen]
        : [],
    ),
  };
};
