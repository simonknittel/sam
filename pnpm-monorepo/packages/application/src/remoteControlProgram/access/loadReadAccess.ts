import type { Prisma } from "@sam-monorepo/database/client";
import {
  ACTIVE_CITIZEN_WHERE,
  getEffectiveReadAccess,
  getEffectiveRequestAccess,
  GranteeKind,
  isGrantee,
  ReadAccessRefusal,
  type ActionCapabilityId,
  type CapabilityId,
  type EffectiveReadAccess,
  type EffectiveRequestAccess,
  type RemoteControlProgramViewer,
  type ShareGrantSource,
} from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import { loadEffectivePermissionsOfCitizens } from "../../auth/effectivePermissionsOfCitizens.js";
import { createUserActor, USER_ACTOR_SELECT } from "../../auth/userActor.js";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import {
  createEventOfMemberWhere,
  getGranteeEventIds,
  loadEventIdsOfMembers,
  toEventMember,
} from "./eventMembers.js";
import {
  hasRemoteControlProgramUse,
  requireRemoteControlProgramCitizen,
} from "./remoteControlProgramPermissions.js";
import {
  createReadableGrantWhere,
  createRequestableGrantWhere,
  SHARE_GRANT_SOURCE_SELECT,
} from "./shareGrantSource.js";

/**
 * The loaders of the effective access (see "Effective access" of
 * `docs/architecture/remote-control-program/README.md`). They read the Unleash flag, the
 * viewers and the grants, and apply `getEffectiveReadAccess()` of the domain.
 * They keep no cache: each read and each lookup of the viewers loads the
 * grants again, thus a revocation or the end of a grant stops the data
 * within seconds (principle 5). The state delivery of the relay service
 * reuses a lookup for a short time (see `findWatchingViewers()`). The time
 * of the validity is `context.now()`, the time of the relay.
 */

const NO_EVENT_IDS: ReadonlySet<string> = new Set();

const toViewer = (
  citizenId: string,
  actor: Actor,
  eventIds: ReadonlySet<string>,
): RemoteControlProgramViewer => ({
  citizenId,
  roleIds: actor.roleIds,
  eventIds,
  hasRemoteControlProgramUse: hasRemoteControlProgramUse(actor),
});

/**
 * The grants that name the viewer as a grantee now: the citizen, a role or
 * an event of the viewer, or everyone. A relation filter matches the grants
 * to the members of an event.
 */
const createGrantOfViewerWhere = (
  citizenId: string,
  actor: Actor,
): Prisma.ShareGrantWhereInput => ({
  OR: [
    { granteeKind: GranteeKind.citizen, granteeCitizenId: citizenId },
    {
      granteeKind: GranteeKind.role,
      granteeRoles: { some: { roleId: { in: [...actor.roleIds] } } },
    },
    { granteeKind: GranteeKind.everyone },
    {
      granteeKind: GranteeKind.event_participants,
      granteeEvent: {
        is: createEventOfMemberWhere(toEventMember(citizenId, actor)),
      },
    },
  ],
});

export interface ViewerRequestAccessInput {
  readonly ownerCitizenId: string;
  readonly capabilityId: ActionCapabilityId;
}

/**
 * Whether the viewer (the actor) can request the actions of the capability
 * of the owner now (`getEffectiveRequestAccess()` of the domain). Admin mode
 * replaces the permission, but not a grant. One query for the grants of the
 * owner that name the viewer. The local access layer of the runtime of the
 * owner decides later.
 *
 * @throws ForbiddenError for the errors of
 * `requireRemoteControlProgramCitizen()`: no citizen, or an admin who assumes
 * the user
 */
export const loadRequestAccessOfViewer = (
  context: ApplicationContext,
  actor: Actor,
  { ownerCitizenId, capabilityId }: ViewerRequestAccessInput,
): Promise<EffectiveRequestAccess> =>
  withSpan(context, "loadRequestAccessOfViewer", async () => {
    const citizen = requireRemoteControlProgramCitizen(actor);
    const now = context.now();

    const [isProgramTurnedOff, grants] = await Promise.all([
      context.isRemoteControlProgramTurnedOff(),
      // The owner needs no grant
      citizen.id === ownerCitizenId
        ? []
        : context.prisma.shareGrant.findMany({
            where: {
              AND: [
                createRequestableGrantWhere(ownerCitizenId, capabilityId, now),
                createGrantOfViewerWhere(citizen.id, actor),
              ],
            },
            select: SHARE_GRANT_SOURCE_SELECT,
          }),
    ]);

    return getEffectiveRequestAccess({
      isProgramTurnedOff,
      // The query gives only the grants of the events of the viewer
      viewer: toViewer(citizen.id, actor, getGranteeEventIds(grants)),
      ownerCitizenId,
      capabilityId,
      grants,
      now,
    });
  });

export interface ViewerRequestAccessToOwners {
  readonly viewer: RemoteControlProgramViewer;
  /**
   * The access of the viewer to the actions of the capability of the viewer
   * and of each owner with a valid grant for actions that names the viewer
   * now. A refused access tells the reason.
   */
  readonly accessByOwnerCitizenId: ReadonlyMap<string, EffectiveRequestAccess>;
}

/**
 * Like `loadRequestAccessOfViewer()`, but for all owners: the viewer, and
 * each owner whose grant for actions of the capability names the viewer now.
 * One query for the grants of all owners and all grantee kinds.
 *
 * @throws ForbiddenError for the errors of
 * `requireRemoteControlProgramCitizen()`: no citizen, or an admin who assumes
 * the user
 */
export const loadRequestAccessOfViewerToOwners = (
  context: ApplicationContext,
  actor: Actor,
  { capabilityId }: { readonly capabilityId: ActionCapabilityId },
): Promise<ViewerRequestAccessToOwners> =>
  withSpan(context, "loadRequestAccessOfViewerToOwners", async () => {
    const citizen = requireRemoteControlProgramCitizen(actor);
    const now = context.now();

    const [isProgramTurnedOff, grantRows] = await Promise.all([
      context.isRemoteControlProgramTurnedOff(),
      context.prisma.shareGrant.findMany({
        where: {
          AND: [
            createRequestableGrantWhere(null, capabilityId, now),
            createGrantOfViewerWhere(citizen.id, actor),
          ],
        },
        select: SHARE_GRANT_SOURCE_SELECT,
      }),
    ]);

    // The query gives only the grants of the events of the viewer
    const viewer = toViewer(citizen.id, actor, getGranteeEventIds(grantRows));
    const grantsByOwnerCitizenId = Map.groupBy(
      grantRows,
      (grant) => grant.ownerId,
    );
    const owners = new Set([
      viewer.citizenId,
      ...grantsByOwnerCitizenId.keys(),
    ]);

    return {
      viewer,
      accessByOwnerCitizenId: new Map(
        Array.from(owners, (ownerCitizenId) => [
          ownerCitizenId,
          getEffectiveRequestAccess({
            isProgramTurnedOff,
            viewer,
            ownerCitizenId,
            capabilityId,
            grants: grantsByOwnerCitizenId.get(ownerCitizenId) ?? [],
            now,
          }),
        ]),
      ),
    };
  });

export interface ViewerReadAccessInput {
  readonly capabilityIds: readonly CapabilityId[];
  /**
   * The owners that the viewer wants to read. Without the list: the viewer
   * and all owners with a valid grant for the viewer for one of the
   * capabilities.
   */
  readonly ownerCitizenIds?: readonly string[];
}

export interface ViewerReadAccess {
  readonly isProgramTurnedOff: boolean;
  readonly viewer: RemoteControlProgramViewer;
  /**
   * The access of the viewer to each owner, for each capability: with
   * `ownerCitizenIds`, one value for each of them. Without it, the viewer and
   * the owners with a valid grant. A refused access tells the reason.
   */
  readonly accessByCapabilityId: ReadonlyMap<
    CapabilityId,
    ReadonlyMap<string, EffectiveReadAccess>
  >;
}

/**
 * The access of one viewer (the actor) to the data of some capabilities of
 * many owners, for the reads of the consumers. Admin mode replaces the
 * permissions, but not a grant (see `remoteControlProgramPermissions.ts`). The
 * rows of deleted owners give no grant. One query for the grants of all
 * capabilities and all grantee kinds: a relation filter matches the grants
 * to the members of an event.
 *
 * @throws ForbiddenError for the errors of
 * `requireRemoteControlProgramCitizen()`: no citizen, or an admin who assumes
 * the user
 */
export const loadReadAccessOfViewer = (
  context: ApplicationContext,
  actor: Actor,
  { capabilityIds, ownerCitizenIds }: ViewerReadAccessInput,
): Promise<ViewerReadAccess> =>
  withSpan(context, "loadReadAccessOfViewer", async () => {
    const citizen = requireRemoteControlProgramCitizen(actor);
    const now = context.now();

    const [isProgramTurnedOff, grantRows] = await Promise.all([
      context.isRemoteControlProgramTurnedOff(),
      context.prisma.shareGrant.findMany({
        where: {
          AND: [
            createReadableGrantWhere(capabilityIds, now),
            ownerCitizenIds ? { ownerId: { in: [...ownerCitizenIds] } } : {},
            createGrantOfViewerWhere(citizen.id, actor),
          ],
        },
        select: SHARE_GRANT_SOURCE_SELECT,
      }),
    ]);

    // The query gives only the grants of the events of the viewer
    const viewer = toViewer(citizen.id, actor, getGranteeEventIds(grantRows));
    const grantsByOwnerCitizenId = Map.groupBy(
      grantRows,
      (grant) => grant.ownerId,
    );
    const owners = new Set(
      ownerCitizenIds ?? [viewer.citizenId, ...grantsByOwnerCitizenId.keys()],
    );

    return {
      isProgramTurnedOff,
      viewer,
      accessByCapabilityId: new Map(
        capabilityIds.map((capabilityId) => [
          capabilityId,
          new Map(
            Array.from(owners, (ownerCitizenId) => [
              ownerCitizenId,
              getEffectiveReadAccess({
                isProgramTurnedOff,
                viewer,
                ownerCitizenId,
                capabilityId,
                grants: grantsByOwnerCitizenId.get(ownerCitizenId) ?? [],
                now,
              }),
            ]),
          ),
        ]),
      ),
    };
  });

/**
 * `loadReadAccessOfViewer()` for one capability, for example for the reads
 * of a feed: the access of the viewer to each owner
 */
export const loadReadAccessOfViewerToCapability = async (
  context: ApplicationContext,
  actor: Actor,
  {
    capabilityId,
    ownerCitizenIds,
  }: {
    readonly capabilityId: CapabilityId;
    readonly ownerCitizenIds?: readonly string[];
  },
) => {
  const { viewer, accessByCapabilityId } = await loadReadAccessOfViewer(
    context,
    actor,
    { capabilityIds: [capabilityId], ownerCitizenIds },
  );
  const accessByOwnerCitizenId = accessByCapabilityId.get(capabilityId);
  if (!accessByOwnerCitizenId)
    throw new Error("The access to the capability is missing");

  return { viewer, accessByOwnerCitizenId };
};

export interface WatchingCitizen {
  readonly citizenId: string;
  /** Applies only while the user of the citizen is an admin */
  readonly adminMode: boolean;
}

export interface OwnerReadAccessInput {
  readonly ownerCitizenId: string;
  /**
   * The viewers of each capability, for example the viewers with a valid
   * watch lease. Each citizen once for each capability.
   */
  readonly viewersByCapabilityId: ReadonlyMap<
    CapabilityId,
    readonly WatchingCitizen[]
  >;
}

/** One access for each viewer of the input, for each capability */
export type OwnerReadAccess = ReadonlyMap<
  CapabilityId,
  ReadonlyMap<string, EffectiveReadAccess>
>;

/**
 * Loads the viewers once, and gives the actor of a viewer with admin mode
 * or without it. The actor has no session. A viewer who is deleted, banned
 * or has no user has no actor.
 */
const loadViewerActors = async (
  context: ApplicationContext,
  citizenIds: readonly string[],
): Promise<(citizenId: string, adminMode: boolean) => Actor | null> => {
  const where = { id: { in: [...citizenIds] } };
  const [citizens, permissionsByCitizenId] = await Promise.all([
    context.prisma.citizen.findMany({
      where: {
        AND: [
          where,
          ACTIVE_CITIZEN_WHERE,
          { user: { is: { bannedAt: null } } },
        ],
      },
      select: {
        id: true,
        handle: true,
        user: { select: { id: true, ...USER_ACTOR_SELECT } },
      },
    }),
    loadEffectivePermissionsOfCitizens(context, where),
  ]);
  const accountsByCitizenId = new Map(
    citizens.flatMap(({ user, ...citizen }) =>
      user ? [[citizen.id, { user, citizen }] as const] : [],
    ),
  );

  return (citizenId, adminMode) => {
    const account = accountsByCitizenId.get(citizenId);
    if (!account) return null;

    return createUserActor({
      userId: account.user.id,
      user: account.user,
      citizen: account.citizen,
      effectiveRoles: permissionsByCitizenId.get(citizenId) ?? null,
      adminMode,
    });
  };
};

/**
 * The access of many viewers to the entries of some capabilities of one
 * owner, for the delivery of new entries. The relay service has no session,
 * thus it builds the actor of each viewer: the current roles, and admin mode
 * for an admin whose lease of the capability has it. A viewer must pass the
 * clearance page: a banned or deleted viewer, or a viewer without
 * `login;manage`, gets `remote_control_program_permission_missing`. No
 * permission check of a caller: the relay service calls it for each lookup
 * of the viewers. The queries are the same for one capability and for many:
 * the grants, the viewers and their roles in parallel, then the memberships
 * of the viewers in the events of the grants to the members of an event.
 * Only an owner with such a grant needs this query.
 */
export const loadReadAccessToOwner = (
  context: ApplicationContext,
  { ownerCitizenId, viewersByCapabilityId }: OwnerReadAccessInput,
): Promise<OwnerReadAccess> =>
  withSpan(context, "loadReadAccessToOwner", async () => {
    const capabilityIdsWithViewers = Array.from(viewersByCapabilityId).flatMap(
      ([capabilityId, viewers]) => (viewers.length > 0 ? [capabilityId] : []),
    );
    const viewerCitizenIds = new Set(
      Array.from(viewersByCapabilityId.values()).flatMap((viewers) =>
        viewers.map((viewer) => viewer.citizenId),
      ),
    );
    if (viewerCitizenIds.size === 0)
      return new Map(
        Array.from(viewersByCapabilityId.keys(), (capabilityId) => [
          capabilityId,
          new Map(),
        ]),
      );

    const now = context.now();
    const [isProgramTurnedOff, grants, getActor] = await Promise.all([
      context.isRemoteControlProgramTurnedOff(),
      context.prisma.shareGrant.findMany({
        where: {
          AND: [
            createReadableGrantWhere(capabilityIdsWithViewers, now),
            { ownerId: ownerCitizenId },
          ],
        },
        select: SHARE_GRANT_SOURCE_SELECT,
      }),
      loadViewerActors(context, Array.from(viewerCitizenIds)),
    ]);
    const eventIdsByViewerId = await loadEventIdsOfMembers(
      context,
      getGranteeEventIds(grants),
      Array.from(viewerCitizenIds).flatMap((citizenId) => {
        const actor = getActor(citizenId, false);
        return actor ? [toEventMember(citizenId, actor)] : [];
      }),
    );

    return new Map(
      Array.from(viewersByCapabilityId, ([capabilityId, viewers]) => [
        capabilityId,
        new Map(
          viewers.map(({ citizenId, adminMode }) => {
            const actor = getActor(citizenId, adminMode);
            if (!actor?.hasClearance())
              return [
                citizenId,
                {
                  isGranted: false,
                  refusal:
                    ReadAccessRefusal.RemoteControlProgramPermissionMissing,
                },
              ];

            return [
              citizenId,
              getEffectiveReadAccess({
                isProgramTurnedOff,
                viewer: toViewer(
                  citizenId,
                  actor,
                  eventIdsByViewerId.get(citizenId) ?? NO_EVENT_IDS,
                ),
                ownerCitizenId,
                capabilityId,
                grants,
                now,
              }),
            ];
          }),
        ),
      ]),
    );
  });

/**
 * The citizens of the input that the grant names as grantees now
 * (`isGrantee()` of the domain), with their current roles and their current
 * memberships of the event of the grant. Like the delivery of the relay
 * service, a citizen who is deleted, banned or has no user is no grantee. It
 * does not check the validity of the grant and the permissions of the
 * citizens.
 */
export const findGranteesOfGrant = (
  context: ApplicationContext,
  grant: ShareGrantSource,
  citizenIds: readonly string[],
): Promise<string[]> =>
  withSpan(context, "findGranteesOfGrant", async () => {
    if (citizenIds.length === 0) return [];

    const getActor = await loadViewerActors(context, citizenIds);
    const candidates = citizenIds.flatMap((citizenId) => {
      const actor = getActor(citizenId, false);
      return actor ? [{ citizenId, actor }] : [];
    });
    const eventIdsByCitizenId = await loadEventIdsOfMembers(
      context,
      getGranteeEventIds([grant]),
      candidates.map(({ citizenId, actor }) => toEventMember(citizenId, actor)),
    );

    return candidates.flatMap(({ citizenId, actor }) =>
      isGrantee(grant, {
        citizenId,
        roleIds: actor.roleIds,
        eventIds: eventIdsByCitizenId.get(citizenId) ?? NO_EVENT_IDS,
      })
        ? [citizenId]
        : [],
    );
  });
