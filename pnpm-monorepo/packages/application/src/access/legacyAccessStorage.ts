import {
  EventTemplateAccessType,
  EventVisibility,
  FlowRoleAccessType,
  WikiPageAccessType,
  type Prisma,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  BriefingTier,
  getBriefingAudience,
  mapBriefingAudienceToEventWikiScope,
  type AccessGrant,
} from "@sam-monorepo/domain";
import {
  ACCESS_GRANT_SELECT,
  getAccessOwnerId,
  toAccessGrants,
  type AccessGrantItem,
} from "./accessGrantRows.js";

/**
 * The previous release of the app reads the access from the old tables and
 * columns. It runs between the expand migration and the release, and again
 * after a rollback. Thus the writers of the grants and the owners also write
 * the old storage, until the contract migration removes it. No reader uses
 * the old storage.
 *
 * The old storage cannot express everything: a citizen grant other than a
 * Manage grant of an event, a Manage grant of a role on an event or a
 * template, an "everyone" grant of a wiki page and the grants of a task have
 * no old equivalent. The old storage of such a grant gives less access or
 * none.
 */

const toEventTemplateAccessType = (level: AccessLevel) =>
  level === AccessLevel.View
    ? EventTemplateAccessType.READ
    : EventTemplateAccessType.EDIT;

const toFlowRoleAccessType = (level: AccessLevel) =>
  level === AccessLevel.View
    ? FlowRoleAccessType.READ
    : FlowRoleAccessType.UPDATE;

const toWikiPageAccessType = (level: AccessLevel) => {
  switch (level) {
    case AccessLevel.View:
      return WikiPageAccessType.READ;
    case AccessLevel.Edit:
      return WikiPageAccessType.EDIT;
    case AccessLevel.Manage:
      return WikiPageAccessType.ADMIN;
    case AccessLevel.Owner:
      throw new Error("The owner grant has no role row");
    default:
      throw new Error(`Unknown access level: ${level satisfies never}`);
  }
};

const getRoleGrants = (grants: readonly AccessGrant[]) =>
  grants.flatMap(({ grantee, level }) =>
    grantee.kind === AccessGranteeKind.Role
      ? [{ roleId: grantee.roleId, level }]
      : [],
  );

/**
 * Call it after the write of the settings of a page: the scopes of a
 * briefing page come from its settings and its grants
 */
export const writeLegacyAccessGrants = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  grants: readonly AccessGrant[],
): Promise<void> => {
  switch (item.kind) {
    case AccessItemKind.EventTemplate:
      await transaction.eventTemplateRoleAccess.deleteMany({
        where: { templateId: item.id },
      });
      await transaction.eventTemplateRoleAccess.createMany({
        data: getRoleGrants(grants).map(({ roleId, level }) => ({
          templateId: item.id,
          roleId,
          type: toEventTemplateAccessType(level),
        })),
      });
      return;

    case AccessItemKind.WikiPage:
      await transaction.wikiPageRoleAccess.deleteMany({
        where: { pageId: item.id },
      });
      await transaction.wikiPageRoleAccess.createMany({
        data: getRoleGrants(grants).map(({ roleId, level }) => ({
          pageId: item.id,
          roleId,
          type: toWikiPageAccessType(level),
        })),
      });
      return;

    case AccessItemKind.BriefingPage: {
      const page = await transaction.wikiPage.findUniqueOrThrow({
        where: { id: item.id },
        select: { visibility: true, editability: true },
      });
      const fields = { ...page, grants };
      const view = mapBriefingAudienceToEventWikiScope(
        getBriefingAudience(fields, BriefingTier.View),
      );
      const edit = mapBriefingAudienceToEventWikiScope(
        getBriefingAudience(fields, BriefingTier.Edit),
      );

      await transaction.wikiPage.update({
        where: { id: item.id },
        data: {
          eventReadScope: view.scope,
          eventReadScopePositionId: view.positionId,
          eventEditScope: edit.scope,
          eventEditScopePositionId: edit.positionId,
        },
        select: { id: true },
      });
      return;
    }

    case AccessItemKind.Event:
      await writeLegacyEventAccess(transaction, item.id, grants);
      return;

    case AccessItemKind.Task:
      return;

    case AccessItemKind.Flow:
      await transaction.flowRoleAccess.deleteMany({
        where: { flowId: item.id },
      });
      await transaction.flowRoleAccess.createMany({
        data: getRoleGrants(grants).map(({ roleId, level }) => ({
          flowId: item.id,
          roleId,
          type: toFlowRoleAccessType(level),
        })),
      });
      return;

    default:
      throw new Error(`Unknown access item kind: ${item.kind satisfies never}`);
  }
};

/**
 * The previous release takes the creator (or the Discord creator) as the
 * organizer of an event. An owner who is not the creator, for example after
 * a transfer or from the Discord sync, becomes a manager in the old storage,
 * thus the owner keeps managing the event after a rollback.
 */
const writeLegacyEventAccess = async (
  transaction: Prisma.TransactionClient,
  eventId: string,
  grants: readonly AccessGrant[],
) => {
  const event = await transaction.event.findUniqueOrThrow({
    where: { id: eventId },
    select: {
      createdById: true,
      accessGrants: { select: ACCESS_GRANT_SELECT },
    },
  });
  const ownerId = getAccessOwnerId(event.accessGrants);
  const isPublic = grants.some(
    ({ grantee }) => grantee.kind === AccessGranteeKind.Everyone,
  );
  const managerIds = new Set(
    grants.flatMap(({ grantee, level }) =>
      grantee.kind === AccessGranteeKind.Citizen && level === AccessLevel.Manage
        ? [grantee.citizenId]
        : [],
    ),
  );
  if (ownerId !== null && ownerId !== event.createdById)
    managerIds.add(ownerId);

  await transaction.eventVisibilityRole.deleteMany({ where: { eventId } });
  await transaction.event.update({
    where: { id: eventId },
    data: {
      visibility: isPublic
        ? EventVisibility.PUBLIC
        : EventVisibility.RESTRICTED,
      /** A role can have a View grant and a Manage grant */
      visibilityRoles: {
        create: [
          ...new Set(getRoleGrants(grants).map(({ roleId }) => roleId)),
        ].map((roleId) => ({ roleId })),
      },
      managers: { set: [...managerIds].map((id) => ({ id })) },
    },
    select: { id: true },
  });
};

/**
 * Call it after the write of the owner grant. The templates and the pages of
 * the global wiki had an owner column; the owner of an event is a manager in
 * the old storage (see `writeLegacyEventAccess()`). The briefing pages, the
 * tasks and the career flows had no owner.
 */
export const writeLegacyOwner = async (
  transaction: Prisma.TransactionClient,
  item: AccessGrantItem,
  ownerId: string | null,
): Promise<void> => {
  switch (item.kind) {
    case AccessItemKind.EventTemplate:
      await transaction.eventTemplate.update({
        where: { id: item.id },
        data: { ownedById: ownerId },
        select: { id: true },
      });
      return;

    case AccessItemKind.Event: {
      const event = await transaction.event.findUniqueOrThrow({
        where: { id: item.id },
        select: { accessGrants: { select: ACCESS_GRANT_SELECT } },
      });
      await writeLegacyEventAccess(
        transaction,
        item.id,
        toAccessGrants(event.accessGrants),
      );
      return;
    }

    case AccessItemKind.WikiPage:
      await transaction.wikiPage.update({
        where: { id: item.id },
        data: { ownerId },
        select: { id: true },
      });
      return;

    case AccessItemKind.BriefingPage:
    case AccessItemKind.Task:
    case AccessItemKind.Flow:
      return;

    default:
      throw new Error(`Unknown access item kind: ${item.kind satisfies never}`);
  }
};
