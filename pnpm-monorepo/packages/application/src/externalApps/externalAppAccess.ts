import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  AccessLevel,
  EXTERNAL_APP_ACCESS,
  resolveAccess,
  type AccessViewer,
} from "@sam-monorepo/domain";
import { toAccessGrants } from "../access/accessGrantRows.js";
import { buildViewerAccessGrantWhere } from "../access/accessGrantWhere.js";
import { lockAccessItem } from "../access/accessItemLock.js";
import { toAccessViewer } from "../access/accessViewer.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError } from "../errors.js";
import { ExternalAppErrorMessage } from "./externalAppErrors.js";
import { EXTERNAL_APP_SELECT, type ExternalAppRow } from "./externalAppRows.js";

export interface ExternalAppPermissions {
  /** Open the app. No app without an iframe can open. */
  readonly canOpen: boolean;
  /** The team: change the description and the image */
  readonly canEdit: boolean;
  /** `externalApp;manage`: change everything */
  readonly canManage: boolean;
}

export const toExternalAppViewer = (actor: Actor): AccessViewer =>
  toAccessViewer(actor, EXTERNAL_APP_ACCESS);

export const resolveExternalAppPermissions = (
  app: Pick<ExternalAppRow, "publishedAt" | "iframe"> & {
    readonly accessGrants: Parameters<typeof toAccessGrants>[0];
  },
  viewer: AccessViewer,
): ExternalAppPermissions => {
  const { canView, canEdit, canManage } = resolveAccess({
    configuration: EXTERNAL_APP_ACCESS,
    item: {
      ownerId: null,
      deletedAt: null,
      grants: toAccessGrants(app.accessGrants),
    },
    viewer,
  });

  return {
    canOpen:
      app.iframe !== null && (app.publishedAt === null ? canEdit : canView),
    canEdit,
    canManage,
  };
};

/** The database filter of `canEdit` */
export const buildEditableExternalAppsWhere = (
  viewer: AccessViewer,
): Prisma.ExternalAppWhereInput =>
  viewer.hasOverridePermission
    ? {}
    : {
        accessGrants: {
          some: buildViewerAccessGrantWhere(
            EXTERNAL_APP_ACCESS,
            viewer,
            AccessLevel.Edit,
          ),
        },
      };

/**
 * @throws NotFoundError when the app does not exist, and also when the actor
 * can neither open nor change it: deliberately indistinguishable
 * @throws ForbiddenError when the actor can only open the app
 */
export const requireEditableExternalApp = async (
  context: Pick<ApplicationContext, "prisma">,
  actor: Actor,
  externalAppId: string,
): Promise<{
  readonly app: ExternalAppRow;
  readonly permissions: ExternalAppPermissions;
}> => {
  const app = await context.prisma.externalApp.findUnique({
    where: { id: externalAppId },
    select: EXTERNAL_APP_SELECT,
  });
  if (!app) throw new NotFoundError(ExternalAppErrorMessage.NotFound);

  const permissions = resolveExternalAppPermissions(
    app,
    toExternalAppViewer(actor),
  );
  if (!permissions.canEdit)
    throw permissions.canOpen
      ? new ForbiddenError(ExternalAppErrorMessage.NotEditable)
      : new NotFoundError(ExternalAppErrorMessage.NotFound);

  return { app, permissions };
};

/**
 * Locks the app until the end of the transaction (see `lockAccessItem()`),
 * thus no parallel change comes between this read and the write
 *
 * @throws NotFoundError when the app does not exist
 */
export const lockExternalApp = async (
  transaction: Prisma.TransactionClient,
  externalAppId: string,
): Promise<ExternalAppRow> => {
  const access = await lockAccessItem(transaction, {
    kind: AccessItemKind.ExternalApp,
    id: externalAppId,
  });
  if (!access) throw new NotFoundError(ExternalAppErrorMessage.NotFound);

  return transaction.externalApp.findUniqueOrThrow({
    where: { id: externalAppId },
    select: EXTERNAL_APP_SELECT,
  });
};
