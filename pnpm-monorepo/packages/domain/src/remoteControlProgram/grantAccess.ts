import {
  ShareGrantGranteeKind as GranteeKind,
  type Event,
  type ShareGrant,
  type ShareGrantExcludedCitizen,
  type ShareGrantGranteeRole,
} from "@sam-monorepo/database/browser";
import { getEventEndTime } from "../events/eventEndTime.js";
import type { ActionCapabilityId, CapabilityId } from "./catalog.js";
import {
  GAME_ACTION_NAMES,
  toKnownGameActionNames,
  type GameActionName,
} from "./gameActions.js";

/**
 * The rules of the remote access layer (see "Access layers" of
 * `docs/architecture/remote-control-program/README.md`). The read use cases and the
 * delivery of the relay use the same rule. All times are the times of the
 * relay, not of the runtimes.
 */

/**
 * Who a grant gives access to: the values of the Prisma enum of the grants.
 * `citizen`: one citizen. `role`: all citizens with at least one of the
 * roles, at the time of each access. `everyone`: all citizens who can use the
 * Remote Control Program. `event_participants`: the active participants, the
 * managers and the organizer of one event, at the time of each access, only
 * for a live grant (see `isHistoryGranteeKind()`).
 */
export { GranteeKind };

/**
 * The roles of one grant. An owner usually shares with some roles. 50 is far
 * above this, and bounds the rows of each delivery.
 */
export const MAXIMUM_GRANTEE_ROLES = 50;

/**
 * The exceptions of one grant. An owner usually excludes some citizens. 50
 * is far above this, and bounds the rows of each delivery.
 */
export const MAXIMUM_EXCLUDED_CITIZENS = 50;

/**
 * The owners that one consumer can watch and read at a time, for example the
 * citizens of a lineup. It bounds the rows of each read and each delivery.
 */
export const MAXIMUM_WATCHED_OWNERS = 100;

/**
 * The operation of a grant tells its kind. A grant has exactly one operation
 * (a CHECK constraint of the database). `read` and `read_history` are only
 * for the states and the feeds, `request` only for the actions (see
 * `READABLE_CAPABILITY_IDS` and `ACTION_CAPABILITY_IDS` of the catalog).
 */
export enum GrantOperation {
  /** A live grant: the data of its validity period inside the live window */
  Read = "read",
  /** A history grant: all data before the live window. It has no end. */
  ReadHistory = "read_history",
  /**
   * A grant for actions: the grantee can request the actions that it names
   * (`actionNames`, decision 67) in its validity period. It has the fields of
   * a live grant.
   */
  Request = "request",
}

/**
 * The data of the last 8 hours (the time of the observation) is live data
 * (decision 31 of `docs/architecture/remote-control-program/README.md`). The live grants
 * decide on it, and the history grants decide on the older data (decision
 * 30).
 */
export const LIVE_WINDOW_HOURS = 8;

const LIVE_WINDOW_MILLISECONDS = LIVE_WINDOW_HOURS * 60 * 60 * 1000;

/** The data before this time is history */
export const getLiveWindowStart = (now: Date) =>
  new Date(now.getTime() - LIVE_WINDOW_MILLISECONDS);

/**
 * The columns of a grant that the rule reads. An unknown value of
 * `capabilityIds`, `operations` or `actionNames` gives no access.
 */
export type ShareGrantSource = Readonly<
  Pick<
    ShareGrant,
    | "id"
    | "ownerId"
    | "granteeKind"
    | "granteeCitizenId"
    | "granteeEventId"
    | "capabilityIds"
    | "operations"
    | "actionNames"
    | "startsAt"
    | "endsAt"
    | "revokedAt"
  >
> & {
  readonly granteeRoles: readonly Pick<ShareGrantGranteeRole, "roleId">[];
  /** The exceptions of the grant (see `isGrantee()`) */
  readonly excludedCitizens: readonly Pick<
    ShareGrantExcludedCitizen,
    "citizenId"
  >[];
};

export interface RemoteControlProgramViewer {
  readonly citizenId: string;
  /** The effective roles of the viewer, with the inherited roles */
  readonly roleIds: ReadonlySet<string>;
  /**
   * The events where the viewer is an active participant, a manager or the
   * organizer, at the time of the access. A deleted event is not in the set.
   * The loaders give only the events of the grants that they check.
   */
  readonly eventIds: ReadonlySet<string>;
  /** `remoteControlProgram;use` */
  readonly hasRemoteControlProgramUse: boolean;
}

/**
 * The entries whose time of the observation is in this range. The start
 * belongs to the range, the end does not. Null: no limit on this side.
 */
export interface VisibleTimeRange {
  readonly start: Date | null;
  readonly end: Date | null;
}

export enum ReadAccessRefusal {
  ProgramTurnedOff = "program_turned_off",
  RemoteControlProgramPermissionMissing = "remote_control_program_permission_missing",
  NoValidGrant = "no_valid_grant",
}

/**
 * The grants of an access. The values do not depend on the time of the read,
 * thus a consumer can compare two of them. `getVisibleTimeRanges()` gives
 * the data of a time.
 */
export interface ReadAccessGrants {
  /**
   * The validity periods of the valid live grants together. They give only
   * the data inside the live window. Null: no valid live grant. No limit for
   * the owner.
   */
  readonly liveTimeRange: VisibleTimeRange | null;
  /**
   * A valid history grant gives all data before the live window. True for
   * the owner.
   */
  readonly hasHistory: boolean;
}

export type EffectiveReadAccess =
  | ({ readonly isGranted: true } & ReadAccessGrants)
  | { readonly isGranted: false; readonly refusal: ReadAccessRefusal };

export interface ReadAccessInput {
  /** The Unleash flag of the organization (`DisableRemoteControlProgram`) */
  readonly isProgramTurnedOff: boolean;
  readonly viewer: RemoteControlProgramViewer;
  readonly ownerCitizenId: string;
  readonly capabilityId: CapabilityId;
  /** The grants of the owner. The rule ignores the grants of other owners. */
  readonly grants: readonly ShareGrantSource[];
  readonly now: Date;
}

const UNLIMITED_TIME_RANGE: VisibleTimeRange = { start: null, end: null };

/**
 * True when the grant names the viewer as a grantee and does not exclude the
 * viewer. An exception applies only to its grant: a different grant can
 * still give the viewer access. It does not check the owner, the
 * capabilities, the operations, the validity and the permissions (see
 * `getEffectiveReadAccess()`).
 */
export const isGrantee = (
  grant: ShareGrantSource,
  viewer: Pick<
    RemoteControlProgramViewer,
    "citizenId" | "roleIds" | "eventIds"
  >,
) => {
  if (
    grant.excludedCitizens.some(
      ({ citizenId }) => citizenId === viewer.citizenId,
    )
  )
    return false;

  switch (grant.granteeKind) {
    case GranteeKind.citizen:
      return grant.granteeCitizenId === viewer.citizenId;

    case GranteeKind.role:
      return grant.granteeRoles.some(({ roleId }) =>
        viewer.roleIds.has(roleId),
      );

    case GranteeKind.everyone:
      return true;

    case GranteeKind.event_participants:
      return (
        grant.granteeEventId !== null &&
        viewer.eventIds.has(grant.granteeEventId)
      );

    default:
      throw new Error(
        `Unknown grantee kind: ${grant.granteeKind satisfies never}`,
      );
  }
};

/**
 * The grantee kinds of a history grant. A history grant has no end, and the
 * members of an event change: a history grant to the members of an event
 * would give all older data to each later member. Thus the members of an
 * event get only live grants. The database does not refuse such a grant,
 * thus the rule ignores it.
 */
export const isHistoryGranteeKind = (granteeKind: GranteeKind) => {
  switch (granteeKind) {
    case GranteeKind.citizen:
    case GranteeKind.role:
    case GranteeKind.everyone:
      return true;

    case GranteeKind.event_participants:
      return false;

    default:
      throw new Error(`Unknown grantee kind: ${granteeKind satisfies never}`);
  }
};

/** A grant is valid from its start until before its end */
const isValidAt = (grant: ShareGrantSource, now: Date) =>
  grant.revokedAt === null &&
  grant.startsAt <= now &&
  (grant.endsAt === null || now < grant.endsAt);

/**
 * The valid live grants together give one range: they all contain the
 * current time, thus their periods overlap
 */
const getLiveTimeRange = (
  liveGrants: readonly ShareGrantSource[],
): VisibleTimeRange | null => {
  const [firstGrant, ...otherGrants] = liveGrants;
  if (!firstGrant) return null;

  let start = firstGrant.startsAt;
  let end = firstGrant.endsAt;
  for (const grant of otherGrants) {
    if (grant.startsAt < start) start = grant.startsAt;
    if (end !== null && (grant.endsAt === null || grant.endsAt > end))
      end = grant.endsAt;
  }

  return { start, end };
};

/**
 * The access of a viewer to the data of one capability of one owner (see
 * "Effective access" of `docs/architecture/remote-control-program/README.md`). The local
 * access layer of the owner is not a part of this rule: it decides which
 * data exists. Admin mode replaces `remoteControlProgram;use`, but never a
 * grant (decision 4). The consumers check their own permissions.
 *
 * The owner sees all own data. The age of the data decides which grants
 * apply (decision 30): a valid live grant shows the data of its validity
 * period inside the live window, and a valid history grant shows all data
 * before the live window.
 */
export const getEffectiveReadAccess = ({
  isProgramTurnedOff,
  viewer,
  ownerCitizenId,
  capabilityId,
  grants,
  now,
}: ReadAccessInput): EffectiveReadAccess => {
  if (isProgramTurnedOff)
    return { isGranted: false, refusal: ReadAccessRefusal.ProgramTurnedOff };
  if (!viewer.hasRemoteControlProgramUse)
    return {
      isGranted: false,
      refusal: ReadAccessRefusal.RemoteControlProgramPermissionMissing,
    };

  if (viewer.citizenId === ownerCitizenId)
    return {
      isGranted: true,
      liveTimeRange: UNLIMITED_TIME_RANGE,
      hasHistory: true,
    };

  const validGrants = grants.filter(
    (grant) =>
      grant.ownerId === ownerCitizenId &&
      grant.capabilityIds.includes(capabilityId) &&
      isValidAt(grant, now) &&
      isGrantee(grant, viewer),
  );
  const liveTimeRange = getLiveTimeRange(
    validGrants.filter((grant) =>
      grant.operations.includes(GrantOperation.Read),
    ),
  );
  const hasHistory = validGrants.some(
    (grant) =>
      grant.operations.includes(GrantOperation.ReadHistory) &&
      isHistoryGranteeKind(grant.granteeKind),
  );
  if (liveTimeRange === null && !hasHistory)
    return { isGranted: false, refusal: ReadAccessRefusal.NoValidGrant };

  return { isGranted: true, liveTimeRange, hasHistory };
};

export type EffectiveRequestAccess =
  | {
      readonly isGranted: true;
      /**
       * The game actions that the viewer can request, in the order of
       * `GAME_ACTIONS`, at least one: all for the owner, else the actions of
       * the valid grants for actions together (decision 67).
       * `game_actions` is the only action capability, thus these are its
       * actions.
       */
      readonly actionNames: readonly GameActionName[];
    }
  | { readonly isGranted: false; readonly refusal: ReadAccessRefusal };

export interface RequestAccessInput {
  /** The Unleash flag of the organization (`DisableRemoteControlProgram`) */
  readonly isProgramTurnedOff: boolean;
  readonly viewer: RemoteControlProgramViewer;
  readonly ownerCitizenId: string;
  readonly capabilityId: ActionCapabilityId;
  /** The grants of the owner. The rule ignores the grants of other owners. */
  readonly grants: readonly ShareGrantSource[];
  /** The time of the request */
  readonly now: Date;
}

/**
 * Whether a viewer can request an action of one capability of an owner now
 * (see "Effective access" of
 * `docs/architecture/remote-control-program/README.md`). The refusals are the
 * refusals of a read. The local access layer of the runtime decides later,
 * on the machine of the owner. Admin mode replaces
 * `remoteControlProgram;use`, but never a grant (decision 4).
 *
 * The owner requests all own actions without a grant. A different viewer
 * needs a valid grant with the operation `request` on the capability whose
 * validity period contains the time of the request, and can request only
 * the actions that the valid grants name (decision 67). A grant with `read`
 * or `read_history` gives no actions. Check each action with
 * `canRequestGameAction()`.
 */
export const getEffectiveRequestAccess = ({
  isProgramTurnedOff,
  viewer,
  ownerCitizenId,
  capabilityId,
  grants,
  now,
}: RequestAccessInput): EffectiveRequestAccess => {
  if (isProgramTurnedOff)
    return { isGranted: false, refusal: ReadAccessRefusal.ProgramTurnedOff };
  if (!viewer.hasRemoteControlProgramUse)
    return {
      isGranted: false,
      refusal: ReadAccessRefusal.RemoteControlProgramPermissionMissing,
    };

  if (viewer.citizenId === ownerCitizenId)
    return { isGranted: true, actionNames: GAME_ACTION_NAMES };

  const validGrants = grants.filter(
    (grant) =>
      grant.ownerId === ownerCitizenId &&
      grant.capabilityIds.includes(capabilityId) &&
      grant.operations.includes(GrantOperation.Request) &&
      isValidAt(grant, now) &&
      isGrantee(grant, viewer),
  );
  // A grant without a known action gives nothing
  const actionNames = toKnownGameActionNames(
    validGrants.flatMap((grant) => grant.actionNames),
  );
  if (actionNames.length <= 0)
    return { isGranted: false, refusal: ReadAccessRefusal.NoValidGrant };

  return { isGranted: true, actionNames };
};

/**
 * Whether the access of `getEffectiveRequestAccess()` gives the request of
 * the game action
 */
export const canRequestGameAction = (
  access: EffectiveRequestAccess,
  actionName: GameActionName,
) => access.isGranted && access.actionNames.includes(actionName);

/**
 * The data that the grants give at the time: one or two ranges, sorted and
 * without overlap. The history before the live window, and the range of the
 * live grants inside the live window. Empty without data.
 */
export const getVisibleTimeRanges = (
  { liveTimeRange, hasHistory }: ReadAccessGrants,
  now: Date,
): VisibleTimeRange[] => {
  const liveWindowStart = getLiveWindowStart(now);
  const liveStart =
    liveTimeRange?.start && liveTimeRange.start > liveWindowStart
      ? liveTimeRange.start
      : liveWindowStart;
  const liveRange =
    liveTimeRange &&
    (liveTimeRange.end === null || liveStart < liveTimeRange.end)
      ? { start: liveStart, end: liveTimeRange.end }
      : null;

  if (!hasHistory) return liveRange ? [liveRange] : [];
  if (!liveRange) return [{ start: null, end: liveWindowStart }];
  if (liveRange.start.getTime() === liveWindowStart.getTime())
    return [{ start: null, end: liveRange.end }];

  return [{ start: null, end: liveWindowStart }, liveRange];
};

export const isInVisibleTimeRange = (range: VisibleTimeRange, time: Date) =>
  (range.start === null || range.start <= time) &&
  (range.end === null || time < range.end);

export const isInVisibleTimeRanges = (
  ranges: readonly VisibleTimeRange[],
  time: Date,
) => ranges.some((range) => isInVisibleTimeRange(range, time));

/** The presets of the sharing popover */
export enum GrantValidityPreset {
  OneHour = "one_hour",
  TwoHours = "two_hours",
  /** Only for the grantee kind `event_participants` */
  EventEnd = "event_end",
  NoEnd = "no_end",
}

export interface GrantValidity {
  readonly startsAt: Date;
  /** Null: no end */
  readonly endsAt: Date | null;
}

const ONE_HOUR_MILLISECONDS = 60 * 60 * 1000;

/** The times of the event of a grant to the members of an event */
export type GrantEventTimes = Pick<Event, "startTime" | "endTime">;

/**
 * A preset starts now. The end of `EventEnd` is a copy of the end of the
 * event at this time (`getEventEndTime()`): a later change of the event does
 * not change the grant.
 *
 * @param event The event of a grant to the members of an event, else null
 */
export const getGrantValidityOfPreset = (
  preset: GrantValidityPreset,
  now: Date,
  event: GrantEventTimes | null,
): GrantValidity => {
  switch (preset) {
    case GrantValidityPreset.OneHour:
      return {
        startsAt: now,
        endsAt: new Date(now.getTime() + ONE_HOUR_MILLISECONDS),
      };

    case GrantValidityPreset.TwoHours:
      return {
        startsAt: now,
        endsAt: new Date(now.getTime() + 2 * ONE_HOUR_MILLISECONDS),
      };

    case GrantValidityPreset.EventEnd:
      if (!event)
        throw new Error("The preset until the end of the event needs an event");

      return { startsAt: now, endsAt: getEventEndTime(event) };

    case GrantValidityPreset.NoEnd:
      return { startsAt: now, endsAt: null };

    default:
      throw new Error(
        `Unknown grant validity preset: ${preset satisfies never}`,
      );
  }
};

/** Why the sharing popover refuses a custom validity */
export enum GrantValidityProblem {
  TimeNotValid = "time_not_valid",
  EndNotAfterStart = "end_not_after_start",
  /** A grant that ended gives no access, because the access needs a valid grant now */
  EndNotInFuture = "end_not_in_future",
  /** The older data belongs to the history grants */
  StartBeforeLiveWindow = "start_before_live_window",
}

/**
 * Checks a custom validity of a live grant. The start can be in the past,
 * but not before the live window (decision 8), and in the future. There is
 * no maximum length, because the preset "no end" already gives a grant
 * without a limit.
 *
 * @param currentStartsAt The start of the grant before a change, else null.
 * It stays possible, also when it is now before the live window.
 */
export const findGrantValidityProblem = (
  { startsAt, endsAt }: GrantValidity,
  now: Date,
  currentStartsAt: Date | null = null,
): GrantValidityProblem | null => {
  if (
    Number.isNaN(startsAt.getTime()) ||
    (endsAt !== null && Number.isNaN(endsAt.getTime()))
  )
    return GrantValidityProblem.TimeNotValid;
  if (
    startsAt < getLiveWindowStart(now) &&
    startsAt.getTime() !== currentStartsAt?.getTime()
  )
    return GrantValidityProblem.StartBeforeLiveWindow;
  if (endsAt === null) return null;
  if (endsAt <= startsAt) return GrantValidityProblem.EndNotAfterStart;
  if (endsAt <= now) return GrantValidityProblem.EndNotInFuture;
  return null;
};
