import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  includesAccessLevel,
  type AccessGrant,
  type AccessGrantee,
} from "@sam-monorepo/domain";

/**
 * The conversion between the rows of `AccessGrant` and the grants of the
 * domain. The Prisma enums have the values of the domain enums, but they are
 * separate types.
 */

export const ACCESS_GRANT_SELECT = {
  granteeKind: true,
  granteeCitizenId: true,
  granteeRoleId: true,
  granteePositionId: true,
  level: true,
} as const satisfies Prisma.AccessGrantSelect;

export type AccessGrantRow = Prisma.AccessGrantGetPayload<{
  select: typeof ACCESS_GRANT_SELECT;
}>;

export const toAccessLevel = (level: AccessGrantLevel): AccessLevel => {
  switch (level) {
    case AccessGrantLevel.view:
      return AccessLevel.View;
    case AccessGrantLevel.edit:
      return AccessLevel.Edit;
    case AccessGrantLevel.manage:
      return AccessLevel.Manage;
    case AccessGrantLevel.owner:
      return AccessLevel.Owner;
    default:
      throw new Error(`Unknown access grant level: ${level satisfies never}`);
  }
};

export const toAccessGrantLevel = (level: AccessLevel): AccessGrantLevel => {
  switch (level) {
    case AccessLevel.View:
      return AccessGrantLevel.view;
    case AccessLevel.Edit:
      return AccessGrantLevel.edit;
    case AccessLevel.Manage:
      return AccessGrantLevel.manage;
    case AccessLevel.Owner:
      return AccessGrantLevel.owner;
    default:
      throw new Error(`Unknown access level: ${level satisfies never}`);
  }
};

/**
 * The levels that include the level, for the filters of the lists. On a kind
 * with an owner, the filters thus also find the owner grant.
 */
export const getAccessGrantLevelsFrom = (
  minimumLevel: AccessLevel,
  allowedLevels: readonly AccessLevel[],
): AccessGrantLevel[] =>
  allowedLevels
    .filter((level) => includesAccessLevel(level, minimumLevel))
    .map(toAccessGrantLevel);

/**
 * The CHECK `AccessGrant_grantee_check` makes sure that a citizen grant has a
 * citizen and a role grant has a role
 */
export const toAccessGrantee = (row: AccessGrantRow): AccessGrantee => {
  switch (row.granteeKind) {
    case AccessGrantGranteeKind.citizen:
      return {
        kind: AccessGranteeKind.Citizen,
        citizenId: row.granteeCitizenId!,
      };
    case AccessGrantGranteeKind.role:
      return { kind: AccessGranteeKind.Role, roleId: row.granteeRoleId! };
    case AccessGrantGranteeKind.everyone:
      return { kind: AccessGranteeKind.Everyone };
    case AccessGrantGranteeKind.event_viewers:
      return { kind: AccessGranteeKind.EventViewers };
    case AccessGrantGranteeKind.event_participants:
      return { kind: AccessGranteeKind.EventParticipants };
    case AccessGrantGranteeKind.position:
      return {
        kind: AccessGranteeKind.Position,
        positionId: row.granteePositionId,
      };
    default:
      throw new Error(
        `Unknown access grantee kind: ${row.granteeKind satisfies never}`,
      );
  }
};

interface AccessOwnerGrantRow {
  readonly level: AccessGrantLevel;
  readonly granteeCitizenId: string | null;
}

const findOwnerGrant = <Row extends AccessOwnerGrantRow>(
  rows: readonly Row[],
): Row | undefined =>
  rows.find(({ level }) => level === AccessGrantLevel.owner);

/**
 * The owner from the grant rows of an item (see `accessOwner.ts`). Null: no
 * owner.
 */
export const getAccessOwnerId = (
  rows: readonly AccessOwnerGrantRow[],
): string | null => findOwnerGrant(rows)?.granteeCitizenId ?? null;

/** The citizen of the owner grant, for the pages. Null: no owner. */
export const getAccessOwner = <Citizen>(
  rows: readonly (AccessOwnerGrantRow & {
    readonly granteeCitizen: Citizen | null;
  })[],
): Citizen | null => findOwnerGrant(rows)?.granteeCitizen ?? null;

/**
 * The grants of the domain without the owner grant: the domain keeps the
 * owner apart (see `getAccessOwnerId()`)
 */
export const toAccessGrants = (
  rows: readonly AccessGrantRow[],
): AccessGrant[] =>
  rows.flatMap((row) =>
    row.level === AccessGrantLevel.owner
      ? []
      : [{ grantee: toAccessGrantee(row), level: toAccessLevel(row.level) }],
  );

export const toAccessGrantGranteeKind = (
  kind: AccessGranteeKind,
): AccessGrantGranteeKind => {
  switch (kind) {
    case AccessGranteeKind.Citizen:
      return AccessGrantGranteeKind.citizen;
    case AccessGranteeKind.Role:
      return AccessGrantGranteeKind.role;
    case AccessGranteeKind.Everyone:
      return AccessGrantGranteeKind.everyone;
    case AccessGranteeKind.EventViewers:
      return AccessGrantGranteeKind.event_viewers;
    case AccessGranteeKind.EventParticipants:
      return AccessGrantGranteeKind.event_participants;
    case AccessGranteeKind.Position:
      return AccessGrantGranteeKind.position;
    default:
      throw new Error(`Unknown access grantee kind: ${kind satisfies never}`);
  }
};

/** The grantee columns of a row, as the CHECK `AccessGrant_grantee_check` wants them */
export const toAccessGrantGranteeColumns = (grantee: AccessGrantee) => ({
  granteeKind: toAccessGrantGranteeKind(grantee.kind),
  granteeCitizenId:
    grantee.kind === AccessGranteeKind.Citizen ? grantee.citizenId : null,
  granteeRoleId:
    grantee.kind === AccessGranteeKind.Role ? grantee.roleId : null,
  granteePositionId:
    grantee.kind === AccessGranteeKind.Position ? grantee.positionId : null,
});

/** One nullable column of `AccessGrant` for each item kind */
export type AccessGrantItemColumn =
  | "eventTemplateId"
  | "wikiPageId"
  | "eventId"
  | "taskId"
  | "flowId"
  | "gameMfdDashboardId"
  | "externalAppId";

/** The briefing pages share the column of the wiki pages */
export const getAccessGrantItemColumn = (
  kind: AccessItemKind,
): AccessGrantItemColumn => {
  switch (kind) {
    case AccessItemKind.EventTemplate:
      return "eventTemplateId";
    case AccessItemKind.WikiPage:
    case AccessItemKind.BriefingPage:
      return "wikiPageId";
    case AccessItemKind.Event:
      return "eventId";
    case AccessItemKind.Task:
      return "taskId";
    case AccessItemKind.Flow:
      return "flowId";
    case AccessItemKind.GameMfdDashboard:
      return "gameMfdDashboardId";
    case AccessItemKind.ExternalApp:
      return "externalAppId";
    default:
      throw new Error(`Unknown access item kind: ${kind satisfies never}`);
  }
};

export interface AccessGrantItem {
  readonly kind: AccessItemKind;
  readonly id: string;
}

export const buildAccessGrantItemWhere = ({
  kind,
  id,
}: AccessGrantItem): Prisma.AccessGrantWhereInput => ({
  [getAccessGrantItemColumn(kind)]: id,
});

export const toAccessGrantCreateData = (
  item: AccessGrantItem,
  grant: AccessGrant,
  createdById: string | null,
): Prisma.AccessGrantCreateManyInput => ({
  [getAccessGrantItemColumn(item.kind)]: item.id,
  ...toAccessGrantGranteeColumns(grant.grantee),
  level: toAccessGrantLevel(grant.level),
  createdById,
});
