import type { Prisma } from "@sam-monorepo/database/client";
import { ACCESS_GRANTS_WITHOUT_OWNER_WHERE } from "../access/accessOwner.js";

export enum EventTemplateStatus {
  Active = "active",
  Deleted = "deleted",
  All = "all",
}

/** Whether a template has grants besides the owner, not which ones */
export enum EventTemplateSharing {
  Personal = "personal",
  Shared = "shared",
  All = "all",
}

export const buildEventTemplateStatusWhere = (
  status: EventTemplateStatus,
): Prisma.EventTemplateWhereInput => {
  switch (status) {
    case EventTemplateStatus.Active:
      return { deletedAt: null };

    case EventTemplateStatus.Deleted:
      return { deletedAt: { not: null } };

    case EventTemplateStatus.All:
      return {};

    default:
      throw new Error(`Unknown template status: ${status satisfies never}`);
  }
};

export const buildEventTemplateSharingWhere = (
  sharing: EventTemplateSharing,
): Prisma.EventTemplateWhereInput => {
  switch (sharing) {
    case EventTemplateSharing.Personal:
      return { accessGrants: { none: ACCESS_GRANTS_WITHOUT_OWNER_WHERE } };

    case EventTemplateSharing.Shared:
      return { accessGrants: { some: ACCESS_GRANTS_WITHOUT_OWNER_WHERE } };

    case EventTemplateSharing.All:
      return {};

    default:
      throw new Error(
        `Unknown template sharing filter: ${sharing satisfies never}`,
      );
  }
};
