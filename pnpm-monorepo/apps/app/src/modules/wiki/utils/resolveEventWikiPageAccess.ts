import { WikiPageEventScope } from "@sam-monorepo/database/browser";
import {
  collectPositionScopeIdsForCitizen,
  createEventWikiPagePermissionResolver,
  type EventWikiPagePermissionSource,
} from "@sam-monorepo/domain";
import type { EventWikiContextPosition } from "../queries/getEventWikiContext";
import { getEventWikiPositionOptions } from "./getEventWikiPositionOptions";
import {
  WikiPageAccessReason,
  type WikiPageAccessEntry,
  type WikiPageAccessGroup,
} from "./resolveWikiPageEffectivePermissions";
import { getEventWikiReadAudienceLabel } from "./wikiReadAudienceLabel";

interface Options {
  /** See `isEventWikiScopeAvailable()` */
  readonly participationEnabled: boolean;
  readonly positions: readonly EventWikiContextPosition[];
  readonly titleOf: (pageId: string) => string | undefined;
}

interface Tiers {
  readonly canRead: boolean;
  readonly canEdit: boolean;
}

const NO_TIERS: Tiers = { canRead: false, canEdit: false };

/** The manage tier of a briefing is fixed: the dialog has no setting for it */
const MANAGER_ENTRIES: readonly WikiPageAccessEntry[] = [
  "Organisator",
  "Event-Manager",
  "Rollen mit „Events verwalten“",
].map((label) => ({ label, canRead: true, canEdit: true, canAdmin: true }));

/** A placeholder citizen that is assigned to exactly one position */
const SAMPLE_CITIZEN_ID = "sample-citizen";

const gainsOver = (tiers: Tiers, baseline: Tiers) =>
  (tiers.canRead && !baseline.canRead) || (tiers.canEdit && !baseline.canEdit);

const combine = (first: Tiers, second: Tiers): Tiers => ({
  canRead: first.canRead || second.canRead,
  canEdit: first.canEdit || second.canEdit,
});

/**
 * The positions that a read or edit scope of the page or of one of its
 * ancestors names. Only their branches can get more than the participants.
 */
const collectNamedPositionIds = (
  pagesById: ReadonlyMap<string, EventWikiPagePermissionSource>,
  pageId: string,
) => {
  const positionIds = new Set<string>();
  const visited = new Set<string>();
  let current = pagesById.get(pageId);

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (
      current.eventReadScope === WikiPageEventScope.POSITION &&
      current.eventReadScopePositionId
    )
      positionIds.add(current.eventReadScopePositionId);
    if (
      current.eventEditScope === WikiPageEventScope.POSITION &&
      current.eventEditScopePositionId
    )
      positionIds.add(current.eventEditScopePositionId);
    current = current.parentId ? pagesById.get(current.parentId) : undefined;
  }

  return positionIds;
};

/**
 * Who may read and edit a briefing page, for the access overview of the
 * permission dialog. The resolver of the event wiki runs for one sample
 * viewer of each audience: everybody who sees the event, a participant, and
 * a citizen in each lineup branch that a scope names. Thus the overview
 * includes the inheritance and the limits of the parent pages. An audience
 * shows up only if it gets more than the audiences that contain it.
 */
export const resolveEventWikiPageAccess = (
  pages: readonly EventWikiPagePermissionSource[],
  pageId: string,
  { participationEnabled, positions, titleOf }: Options,
): WikiPageAccessGroup[] => {
  const resolve = (isParticipant: boolean, positionScopeIds: Set<string>) =>
    createEventWikiPagePermissionResolver(
      pages,
      { isParticipant, isEventManager: false, positionScopeIds },
      { frozen: false, participationEnabled },
    ).get(pageId);

  const everybody = resolve(false, new Set());
  if (!everybody) return [];
  const participant = resolve(true, new Set()) ?? NO_TIERS;

  const positionNameOf = (positionId: string) =>
    positions.find((position) => position.id === positionId)?.name;
  const parentIdOf = new Map(
    positions.map((position) => [position.id, position.parentPositionId]),
  );
  const namedPositionIds = collectNamedPositionIds(
    new Map(pages.map((page) => [page.id, page])),
    pageId,
  );
  const positionTiers = new Map(
    [...namedPositionIds].map((positionId) => [
      positionId,
      /** Assigned citizens are participants */
      resolve(
        true,
        collectPositionScopeIdsForCitizen(
          positions.map((position) => ({
            ...position,
            citizenId: position.id === positionId ? SAMPLE_CITIZEN_ID : null,
          })),
          SAMPLE_CITIZEN_ID,
        ),
      ) ?? NO_TIERS,
    ]),
  );

  /** The participants and the named branches above the position */
  const baselineOfPosition = (positionId: string) => {
    let baseline = participant;
    const visited = new Set([positionId]);
    let currentId = parentIdOf.get(positionId) ?? null;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const tiers = positionTiers.get(currentId);
      if (tiers) baseline = combine(baseline, tiers);
      currentId = parentIdOf.get(currentId) ?? null;
    }
    return baseline;
  };

  const inheritedNote = (canEdit: boolean) => {
    const sourceId = canEdit
      ? everybody.editScopeSourceId
      : everybody.readScopeSourceId;
    if (sourceId === pageId) return undefined;
    const title = titleOf(sourceId);
    return title ? `geerbt von "${title}"` : undefined;
  };

  const entries: WikiPageAccessEntry[] = [];
  const addEntry = (label: string, tiers: Tiers, baseline: Tiers) => {
    if (!gainsOver(tiers, baseline)) return;
    entries.push({
      label,
      note: inheritedNote(tiers.canEdit),
      canRead: tiers.canRead,
      canEdit: tiers.canEdit,
      canAdmin: false,
    });
  };

  addEntry("Alle mit Event-Zugriff", everybody, NO_TIERS);
  addEntry(
    getEventWikiReadAudienceLabel(
      { scope: WikiPageEventScope.PARTICIPANTS, positionId: null },
      positionNameOf,
    ),
    participant,
    everybody,
  );
  for (const { id: positionId } of getEventWikiPositionOptions(positions)) {
    const tiers = positionTiers.get(positionId);
    if (!tiers) continue;
    addEntry(
      getEventWikiReadAudienceLabel(
        { scope: WikiPageEventScope.POSITION, positionId },
        positionNameOf,
      ),
      tiers,
      baselineOfPosition(positionId),
    );
  }

  return [
    ...(entries.length > 0
      ? [{ reason: WikiPageAccessReason.EventAudience, entries }]
      : []),
    { reason: WikiPageAccessReason.Manager, entries: MANAGER_ENTRIES },
  ];
};
