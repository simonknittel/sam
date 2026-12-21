import {
  CurrentStateStatus,
  type CurrentStateView,
} from "@/modules/remote-control-program/consumer/currentStates";
import {
  CapabilityId,
  GAME_ACTION_NAMES,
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
import { SAMPLE_PLAYER_STATUS } from "./sampleStates";

// The sample values have vitals, a vehicle and shields
const SAMPLE_VITALS = SAMPLE_PLAYER_STATUS.vitals!;
const SAMPLE_VEHICLE = SAMPLE_PLAYER_STATUS.vehicle!;
const SAMPLE_SHIELDS = SAMPLE_VEHICLE.shields!;

interface SampleVariant {
  readonly health: number;
  readonly hullHealth: number;
  readonly shields: number;
  readonly hasLightsOn: boolean;
  readonly hasVehicle: boolean;
  readonly isStale: boolean;
}

const VARIANTS: readonly SampleVariant[] = [
  {
    health: 92,
    hullHealth: 0.95,
    shields: 0.88,
    hasLightsOn: true,
    hasVehicle: true,
    isStale: false,
  },
  {
    health: 64,
    hullHealth: 0.71,
    shields: 0.42,
    hasLightsOn: false,
    hasVehicle: true,
    isStale: false,
  },
  {
    health: 100,
    hullHealth: 0,
    shields: 0,
    hasLightsOn: false,
    hasVehicle: false,
    isStale: false,
  },
  {
    health: 77,
    hullHealth: 0.83,
    shields: 0.6,
    hasLightsOn: true,
    hasVehicle: true,
    isStale: true,
  },
  {
    health: 38,
    hullHealth: 0.4,
    shields: 0.12,
    hasLightsOn: true,
    hasVehicle: true,
    isStale: false,
  },
];

const createPlayerStatus = (variant: SampleVariant): PlayerStatusValue => ({
  ...SAMPLE_PLAYER_STATUS,
  vitals: {
    ...SAMPLE_VITALS,
    health: { current: variant.health, maximum: 100 },
  },
  vehicle: variant.hasVehicle
    ? {
        ...SAMPLE_VEHICLE,
        hull_health: variant.hullHealth,
        shields: {
          total: variant.shields,
          faces: SAMPLE_SHIELDS.faces.map(() => variant.shields),
        },
        has_lights_on: variant.hasLightsOn,
      }
    : null,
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
  const playerStatus = createPlayerStatus(variant);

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
        capabilityId === CapabilityId.PlayerStatus
          ? { ...view.state, value: playerStatus }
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

/**
 * Invented citizens for the editor and the previews. A selection shows its
 * names with invented values.
 */
export const createSampleGroups = (
  ownRuntime: DashboardRuntime,
  selectedCitizens: readonly GroupCitizen[],
): DashboardGroups => {
  const candidates: readonly GroupCandidate[] = [
    ...SAMPLE_CANDIDATES,
    ...selectedCitizens.map((citizen) => ({
      citizen,
      actionNames: GAME_ACTION_NAMES,
      isOnline: true,
      isOnSameShard: true,
    })),
  ];
  const runtimes = new Map(
    candidates.map(({ citizen }, index) => [
      citizen.id,
      createSampleRuntime(ownRuntime, VARIANTS[index % VARIANTS.length]),
    ]),
  );

  return {
    isPressBlocked: () => false,
    getEntries: (widget) => {
      const { status, entries } = listGroupEntries({
        settings: widget,
        candidates: { candidates, hasViewerShard: true },
        viewer: { id: "sample_viewer", handle: "You" },
        selectedCitizens,
      });

      return {
        status,
        entries: entries.map(({ kind, citizen }): DashboardGroupEntry => ({
          kind,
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
