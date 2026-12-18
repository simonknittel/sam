import {
  ACTIVE_CITIZEN_WHERE,
  MAXIMUM_WATCHED_OWNERS,
} from "@sam-monorepo/domain";
import type { CitizenReference } from "../../citizenReference.js";
import type { ApplicationContext } from "../../context.js";

/**
 * The owners with a grant to "everyone" share with each viewer, thus the list
 * grows with the owners who use the Remote Control Program. A consumer can
 * watch each owner of the list.
 */
const MAXIMUM_LISTED_OWNERS = MAXIMUM_WATCHED_OWNERS;

export interface ListedOwnerCitizens {
  /** Sorted by the handle */
  readonly citizens: CitizenReference[];
  /** True when more owners exist than the list contains */
  readonly hasMoreOwners: boolean;
}

/**
 * The citizens of the owners of a list of `listSharingOwners()` or
 * `listRequestableOwners()`, sorted by the handle. A deleted citizen is not
 * in the list.
 */
export const loadListedOwnerCitizens = async (
  context: ApplicationContext,
  ownerCitizenIds: readonly string[],
): Promise<ListedOwnerCitizens> => {
  if (ownerCitizenIds.length === 0)
    return { citizens: [], hasMoreOwners: false };

  const citizens = await context.prisma.citizen.findMany({
    where: { id: { in: [...ownerCitizenIds] }, ...ACTIVE_CITIZEN_WHERE },
    orderBy: [{ handle: { sort: "asc", nulls: "last" } }, { id: "asc" }],
    take: MAXIMUM_LISTED_OWNERS + 1,
    select: { id: true, handle: true },
  });

  return {
    citizens: citizens.slice(0, MAXIMUM_LISTED_OWNERS),
    hasMoreOwners: citizens.length > MAXIMUM_LISTED_OWNERS,
  };
};
