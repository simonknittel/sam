import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  BriefingAudienceKind,
  toBriefingPageAccessFields,
  type BriefingAudience,
} from "@sam-monorepo/domain";
import {
  toAccessGrantGranteeColumns,
  toAccessGrantLevel,
} from "../src/access/accessGrantRows.js";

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
}

/**
 * The owner and the grants of an event for the `data` of
 * `prisma.event.create()`, also as the creator. Since the grants, the old
 * columns (`createdById`, `visibility`, `visibilityRoles`, `managers`) give
 * no access.
 */
export const eventAccessData = ({
  ownerId,
  isPublic = true,
  viewerRoleIds = [],
  managerIds = [],
}: EventAccessOptions) =>
  ({
    createdById: ownerId,
    ownerId,
    accessGrants: {
      create: [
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
