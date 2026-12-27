import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  GAME_ACTION_NAMES,
  GameCrewRole,
  GameLocomotion,
  type LocationValue,
  type PlayerStatusValue,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import type {
  DashboardGroupEntry,
  DashboardGroups,
} from "./DashboardGroupsContext";
import type { DashboardRuntime } from "./DashboardRuntimeContext";
import { GameConnectionStatus } from "./gameConnectionStatus";
import {
  GroupEntryKind,
  listGroupEntries,
  type GroupCandidate,
  type GroupCitizen,
} from "./groupEntries";
import { SAMPLE_LOCATION, SAMPLE_PLAYER_STATUS } from "./sampleStates";

// The sample values have vitals, a vehicle and shields
const SAMPLE_VITALS = SAMPLE_PLAYER_STATUS.vitals!;
const SAMPLE_VEHICLE = SAMPLE_PLAYER_STATUS.vehicle!;
const SAMPLE_SHIELDS = SAMPLE_VEHICLE.shields!;

interface SampleVariant {
  readonly health: number;
  readonly hullHealth: number;
  readonly shields: number;
  readonly hasLightsOn: boolean;
  /** Null: without a vehicle */
  readonly shipName: string | null;
  /** The smallest level of the location */
  readonly place: string;
  readonly isStale: boolean;
}

const VARIANTS: readonly SampleVariant[] = [
  {
    health: 92,
    hullHealth: 0.95,
    shields: 0.88,
    hasLightsOn: true,
    shipName: "Aegis Gladius",
    place: "Orison",
    isStale: false,
  },
  {
    health: 64,
    hullHealth: 0.71,
    shields: 0.42,
    hasLightsOn: false,
    shipName: "Drake Cutlass Black",
    place: "Seraphim Station",
    isStale: false,
  },
  {
    health: 100,
    hullHealth: 0,
    shields: 0,
    hasLightsOn: false,
    shipName: null,
    place: "Area18",
    isStale: false,
  },
  {
    health: 77,
    hullHealth: 0.83,
    shields: 0.6,
    hasLightsOn: true,
    shipName: "Crusader Mercury Star Runner",
    place: "Levski",
    isStale: true,
  },
  {
    health: 38,
    hullHealth: 0.4,
    shields: 0.12,
    hasLightsOn: true,
    shipName: "Anvil F7A Hornet Mk II",
    place: "Crusader",
    isStale: false,
  },
];

const ON_FOOT = {
  locomotion: GameLocomotion.OnFoot,
  crew_role: GameCrewRole.Unspecified,
  seat_name: null,
  operator_mode: null,
};

const createPlayerStatus = (variant: SampleVariant): PlayerStatusValue => ({
  ...SAMPLE_PLAYER_STATUS,
  vitals: {
    ...SAMPLE_VITALS,
    health: { current: variant.health, maximum: 100 },
    ...(variant.shipName === null && ON_FOOT),
  },
  vehicle: variant.shipName
    ? {
        ...SAMPLE_VEHICLE,
        name: variant.shipName,
        hull_health: variant.hullHealth,
        shields: {
          total: variant.shields,
          faces: SAMPLE_SHIELDS.faces.map(() => variant.shields),
        },
        has_lights_on: variant.hasLightsOn,
      }
    : null,
});

const createLocation = ({ place }: SampleVariant): LocationValue => ({
  ...SAMPLE_LOCATION,
  locations: [
    ...SAMPLE_LOCATION.locations.slice(0, -1),
    { id: place, name: place },
  ],
});

/** The age of the values of an old sample citizen */
const STALE_AGE_MILLISECONDS = 45_000;

const SAMPLE_CANDIDATES: readonly GroupCandidate[] = [
  "Kestrel",
  "Odin_7",
  "Skadi",
  "Marlowe",
  "Nyx",
].map((handle, index) => ({
  citizen: { id: `sample_${index}`, handle },
  actionNames: GAME_ACTION_NAMES,
  isOnline: !VARIANTS[index % VARIANTS.length].isStale,
  isOnSameShard: index < 3,
}));

/**
 * A runtime with the values of a variant. It never sends an action, like the
 * sample runtime of the own data.
 */
const createSampleRuntime = (
  ownRuntime: DashboardRuntime,
  variant: SampleVariant,
): DashboardRuntime => {
  const receivedAt = new Date(
    ownRuntime.now.getTime() - (variant.isStale ? STALE_AGE_MILLISECONDS : 0),
  );
  const values: Partial<Record<StateCapabilityId, unknown>> = {
    [CapabilityId.PlayerStatus]: createPlayerStatus(variant),
    [CapabilityId.Location]: createLocation(variant),
  };

  return {
    ...ownRuntime,
    status: variant.isStale
      ? GameConnectionStatus.Stale
      : GameConnectionStatus.Live,
    getState: <Id extends StateCapabilityId>(
      capabilityId: Id,
    ): CurrentStateView<Id> => {
      const view = ownRuntime.getState(capabilityId);
      if (view.state === null) return view;

      const state =
        capabilityId in values
          ? { ...view.state, value: values[capabilityId] }
          : view.state;
      return {
        status: variant.isStale
          ? CurrentStateStatus.Stale
          : CurrentStateStatus.Current,
        receivedAt,
        state,
      };
    },
  };
};

/** The real citizens that the editor knows */
export interface SampleGroupCitizens {
  /** The citizens with a known name */
  readonly citizens: readonly GroupCitizen[];
  /** The citizens who share with the owner. Null while they load. */
  readonly candidates: readonly GroupCitizen[] | null;
}

const toSampleCandidate = (citizen: GroupCitizen): GroupCandidate => ({
  citizen,
  actionNames: GAME_ACTION_NAMES,
  isOnline: true,
  isOnSameShard: true,
});

/**
 * Invented citizens for the editor and the previews. A selection shows the
 * names of the real citizens with invented values, and NO ACCESS for a
 * citizen who does not share with the owner.
 */
export const createSampleGroups = (
  ownRuntime: DashboardRuntime,
  { citizens, candidates }: SampleGroupCitizens,
): DashboardGroups => {
  // While the candidates load, each selected citizen gets invented values
  const sharingCitizens = candidates ?? citizens;
  const runtimes = new Map(
    [
      ...SAMPLE_CANDIDATES.map(({ citizen }) => citizen),
      ...sharingCitizens,
    ].map((citizen, index) => [
      citizen.id,
      createSampleRuntime(ownRuntime, VARIANTS[index % VARIANTS.length]),
    ]),
  );

  return {
    isPressBlocked: () => false,
    getEntries: (widget) => {
      // Only a selection has `citizen_ids`, thus only it lists real citizens
      const selectedIds = new Set(widget.citizen_ids);
      const { status, entries } = listGroupEntries({
        settings: widget,
        candidates: {
          candidates: [
            ...SAMPLE_CANDIDATES,
            ...sharingCitizens
              .filter(({ id }) => selectedIds.has(id))
              .map(toSampleCandidate),
          ],
          hasViewerShard: true,
        },
        viewer: { id: "sample_viewer", handle: "You" },
        selectedCitizens: citizens,
      });

      return {
        status,
        entries: entries.map(({ kind, citizen }): DashboardGroupEntry => ({
          citizen,
          runtime:
            kind === GroupEntryKind.Viewer
              ? ownRuntime
              : (runtimes.get(citizen.id) ?? null),
        })),
      };
    },
  };
};
