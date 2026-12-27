import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  EXTERNAL_APP_ACCESS,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { toAccessGrants } from "../access/accessGrantRows.js";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import type { AccessTarget } from "../access/accessTarget.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import { requireEditableExternalApp } from "./externalAppAccess.js";
import { ExternalAppErrorMessage } from "./externalAppErrors.js";

/** The team are citizens, and everyone and the roles only open the app */
const isAllowedGrant = ({ grantee, level }: AccessGrant) =>
  (grantee.kind === AccessGranteeKind.Citizen) === (level === AccessLevel.Edit);

const refuseOwner = () =>
  Promise.reject(new Error("An external app has no owner"));

/**
 * @throws ForbiddenError and NotFoundError the errors of
 * `requireEditableExternalApp()`
 */
export const loadExternalAppAccessTarget = async (
  context: ApplicationContext,
  actor: Actor,
  externalAppId: string,
): Promise<AccessTarget> => {
  const { app, permissions } = await requireEditableExternalApp(
    context,
    actor,
    externalAppId,
  );
  const item = { kind: AccessItemKind.ExternalApp, id: app.id } as const;
  const citizenId = actor.citizen?.id ?? null;

  return {
    item,
    configuration: EXTERNAL_APP_ACCESS,
    grants: toAccessGrants(app.accessGrants),
    ownerId: null,
    canChangeAccess: permissions.canManage,
    canTransferOwner: false,
    auditScope: {},
    notFoundMessage: ExternalAppErrorMessage.NotFound,
    validateGrants: async (grants) => {
      if (!grants.every(isAllowedGrant))
        throw new ValidationError(ExternalAppErrorMessage.GrantNotAllowed);
    },
    writeGrants: async (transaction, _previousGrants, grants) => {
      await replaceAccessGrantsInTransaction(
        transaction,
        item,
        grants,
        citizenId,
      );
      await transaction.externalApp.update({
        where: { id: item.id },
        data: { updatedById: citizenId },
        select: { id: true },
      });

      return [];
    },
    validateOwner: refuseOwner,
    writeOwner: refuseOwner,
  };
};
