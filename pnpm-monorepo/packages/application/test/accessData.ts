import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  BriefingAudienceKind,
  toBriefingPageAccessFields,
  type AccessGrant,
  type BriefingAudience,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  buildAccessGrantItemWhere,
  getAccessOwnerId,
  toAccessGrantCreateData,
  toAccessGrantGranteeColumns,
  toAccessGrantLevel,
  toAccessGrants,
  type AccessGrantItem,
} from "../src/access/accessGrantRows.js";
import { toAccessOwnerGrantData } from "../src/access/accessOwner.js";

interface EventAccessOptions {
  /** The owner manages the event. Null: an event without an owner. */
  readonly ownerId: string | null;
  /**
   * An "everyone" View grant: everyone with `event;read` sees the event. The
   * default is a public event, like the old default of `Event.visibility`.
   */
  readonly isPublic?: boolean;
  /** The roles that see a restricted event */
  readonly viewerRoleIds?: readonly string[];
  /** The citizens of the Manage grants */
  readonly managerIds?: readonly string[];
  /** The roles of the Manage grants */
  readonly managerRoleIds?: readonly string[];
}

/**
 * The owner grant and the grants of an event for the `data` of
 * `prisma.event.create()`, the owner also as the creator. The old columns
 * (`createdById`, `visibility`, `visibilityRoles`, `managers`) give no
 * access.
 */
export const eventAccessData = ({
  ownerId,
  isPublic = true,
  viewerRoleIds = [],
  managerIds = [],
  managerRoleIds = [],
}: EventAccessOptions) =>
  ({
    createdById: ownerId,
    accessGrants: {
      create: [
        ...(ownerId === null
          ? []
          : [toAccessOwnerGrantData(AccessItemKind.Event, ownerId, null)]),
        ...(isPublic
          ? [
              {
                granteeKind: AccessGrantGranteeKind.everyone,
                level: AccessGrantLevel.view,
              },
            ]
          : []),
        ...viewerRoleIds.map((roleId) => ({
          granteeKind: AccessGrantGranteeKind.role,
          granteeRoleId: roleId,
          level: AccessGrantLevel.view,
        })),
        ...managerIds.map((citizenId) => ({
          granteeKind: AccessGrantGranteeKind.citizen,
          granteeCitizenId: citizenId,
          level: AccessGrantLevel.manage,
        })),
        ...managerRoleIds.map((roleId) => ({
          granteeKind: AccessGrantGranteeKind.role,
          granteeRoleId: roleId,
          level: AccessGrantLevel.manage,
        })),
      ],
    },
  }) satisfies Partial<Prisma.EventUncheckedCreateInput>;

/**
 * The settings and the grants of a briefing page for its audiences (see
 * `toBriefingPageAccessFields()`), for the `data` of
 * `prisma.wikiPage.create()`
 */
export const briefingPageAccessData = (
  view: BriefingAudienceKind,
  edit: BriefingAudienceKind,
  positionId: string | null = null,
) => {
  const audienceOf = (kind: BriefingAudienceKind): BriefingAudience => ({
    kind,
    positionId: kind === BriefingAudienceKind.Position ? positionId : null,
  });
  const { visibility, editability, grants } = toBriefingPageAccessFields(
    audienceOf(view),
    audienceOf(edit),
  );

  return {
    visibility,
    editability,
    accessGrants: {
      create: grants.map(({ grantee, level }) => ({
        ...toAccessGrantGranteeColumns(grantee),
        level: toAccessGrantLevel(level),
      })),
    },
  } satisfies Partial<Prisma.WikiPageUncheckedCreateInput>;
};

/**
 * The owner grant of an item, for the `data` of `prisma.<item>.create()`
 * (events: see `eventAccessData()`)
 */
export const accessOwnerData = (
  kind: Exclude<
    AccessItemKind,
    AccessItemKind.BriefingPage | AccessItemKind.Flow
  >,
  ownerId: string | null,
) =>
  ownerId === null
    ? {}
    : {
        accessGrants: {
          create: [toAccessOwnerGrantData(kind, ownerId, null)],
        },
      };

/** The citizen of the owner grant of an item */
export const findAccessOwnerId = async (
  item: AccessGrantItem,
): Promise<string | null> =>
  getAccessOwnerId(
    await prisma.accessGrant.findMany({
      where: buildAccessGrantItemWhere(item),
      select: ACCESS_GRANT_SELECT,
    }),
  );

/** The grants of an item as the access reads them */
export const findAccessGrants = async (
  item: AccessGrantItem,
): Promise<AccessGrant[]> =>
  toAccessGrants(
    await prisma.accessGrant.findMany({
      where: buildAccessGrantItemWhere(item),
      select: ACCESS_GRANT_SELECT,
    }),
  );

/** Adds the grants to an item, without the old access tables */
export const createAccessGrants = (
  item: AccessGrantItem,
  grants: readonly AccessGrant[],
) =>
  prisma.accessGrant.createMany({
    data: grants.map((grant) => toAccessGrantCreateData(item, grant, null)),
  });
