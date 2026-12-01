import { MAXIMUM_WATCHED_OWNERS } from "@sam-monorepo/domain";


interface LiveStatusCitizen {
  readonly id: string;
  readonly deletedAt: Date | null;
}

interface LiveStatusPosition<Citizen extends LiveStatusCitizen> {
  readonly showLiveStatus: boolean;
  /** A template position has no citizen */
  readonly citizen?: Citizen | null;
  readonly childPositions?: readonly LiveStatusPosition<Citizen>[];
}

/**
 * The citizen whose Live-Status the position shows. Null without a citizen,
 * for a deleted citizen, and when the option "Live-Status anzeigen" of the
 * position is off. The option applies only to this position, not to its
 * children.
 */
export const getLiveStatusCitizen = <Citizen extends LiveStatusCitizen>(
  position: LiveStatusPosition<Citizen>,
) =>
  position.showLiveStatus && position.citizen && !position.citizen.deletedAt
    ? position.citizen
    : null;

/**
 * The citizens whose Live-Status the lineup shows, in the order of the
 * lineup. A citizen with the option off on one position stays watched when
 * a different position shows the citizen. A lineup seldom has more than
 * `MAXIMUM_WATCHED_OWNERS` citizens: the positions of the other citizens
 * show no live status.
 */
export const getWatchedCitizenIds = (
  positions: readonly LiveStatusPosition<LiveStatusCitizen>[],
) => {
  const citizenIds = new Set<string>();

  const addPositions = (
    children: readonly LiveStatusPosition<LiveStatusCitizen>[],
  ) => {
    for (const position of children) {
      const citizen = getLiveStatusCitizen(position);
      if (citizen) citizenIds.add(citizen.id);
      if (position.childPositions) addPositions(position.childPositions);
    }
  };
  addPositions(positions);

  return [...citizenIds].slice(0, MAXIMUM_WATCHED_OWNERS);
};
