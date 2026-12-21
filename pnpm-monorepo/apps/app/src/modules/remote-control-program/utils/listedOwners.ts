import { getCitizenDisplayName } from "@sam-monorepo/domain";

interface ListedCitizen {
  readonly id: string;
  readonly handle: string | null;
}

export interface ListedOwner {
  readonly citizen: ListedCitizen;
}

/**
 * The viewer and the other owners of a control UI (see `listOwnersOfViewer()`
 * of the application package)
 */
export interface ListedOwners<Owner extends ListedOwner> {
  readonly viewer: ListedCitizen;
  /** Sorted by the handle */
  readonly owners: readonly Owner[];
  /** True when more owners share than the list contains */
  readonly hasMoreOwners: boolean;
}

/** The list of the owners has no deleted citizen */
export const getListedCitizenName = (citizen: ListedCitizen) =>
  getCitizenDisplayName({ ...citizen, deletedAt: null });

/**
 * The listed owner of the citizen id: `viewerOwner` for the viewer, or an
 * owner who shares with the viewer. Undefined for a different citizen, for
 * example from a link to a citizen who does not share any more.
 */
export const findListedOwner = <Owner extends ListedOwner>(
  { viewer, owners }: ListedOwners<Owner>,
  citizenId: string,
  viewerOwner: Owner,
): Owner | undefined =>
  citizenId === viewer.id
    ? viewerOwner
    : owners.find(({ citizen }) => citizen.id === citizenId);
