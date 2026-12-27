import { AuditEventType, GrantOperation } from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { NotFoundError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import { SHARE_GRANT_SOURCE_SELECT } from "../access/shareGrantSource.js";
import {
  createActiveOwnShareGrantWhere,
  OWN_SHARE_GRANT_SELECT,
  toOwnShareGrant,
  type OwnShareGrant,
} from "./ownShareGrant.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";
import {
  toShareGrantFields,
  type UpdateShareGrantInput,
} from "./shareGrantFields.js";
import { signalAccessChange } from "./signalAccessChange.js";

/**
 * The owner (the actor) changes an active own grant. The input has all fields
 * of the grant after the change, with the rules of `createShareGrant()`. The
 * operation cannot change, thus a grant keeps its kind. These values of the
 * grant stay possible: its roles and its event that the owner cannot see any
 * more, its exceptions whose citizen was deleted, and its start before the
 * live window. A history grant keeps its start. Writes
 * `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2`.
 *
 * The loaders of the access keep no cache, thus the next read and the next
 * lookup of the viewers apply the change. The watching grantees of a live
 * grant before and after the change get `ACCESS_CHANGED_EVENT_NAME`, thus
 * their consumers of the states show or remove the values at once.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, or
 * for an admin who assumes the user (`RemoteControlProgramErrorMessage`)
 * @throws NotFoundError when the actor has no active grant of the operation
 * with the id (`ShareGrantErrorMessage.GrantNotFound`)
 * @throws ValidationError the errors of `toShareGrantFields()`
 */
export const updateShareGrant = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateShareGrantInput,
): Promise<OwnShareGrant> =>
  withSpan(context, "updateShareGrant", async () => {
    const citizen = requireRemoteControlProgramUse(actor);
    const now = context.now();

    const previousGrant = await context.prisma.shareGrant.findFirst({
      where: {
        AND: [
          createActiveOwnShareGrantWhere(citizen.id, now),
          { id: input.grant_id, operations: { has: input.operation } },
        ],
      },
      select: SHARE_GRANT_SOURCE_SELECT,
    });
    if (!previousGrant)
      throw new NotFoundError(ShareGrantErrorMessage.GrantNotFound);

    const fields = await toShareGrantFields(
      context,
      actor,
      citizen.id,
      input,
      now,
      previousGrant,
    );
    const { granteeRoleIds, excludedCitizenIds, ...columns } = fields;

    // A grant that the owner revokes at the same time stays revoked
    const grant = await context.prisma.shareGrant.update({
      where: { id: previousGrant.id },
      data: {
        ...columns,
        granteeRoles: {
          deleteMany: {},
          create: granteeRoleIds.map((roleId) => ({ roleId })),
        },
        excludedCitizens: {
          deleteMany: {},
          create: excludedCitizenIds.map((citizenId) => ({ citizenId })),
        },
      },
      select: OWN_SHARE_GRANT_SELECT,
    });

    await context.audit.create([
      {
        type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2,
        data: {
          grantId: grant.id,
          ownerCitizenId: citizen.id,
          ...fields,
          previousGranteeKind: previousGrant.granteeKind,
          previousGranteeCitizenId: previousGrant.granteeCitizenId,
          previousGranteeRoleIds: previousGrant.granteeRoles.map(
            ({ roleId }) => roleId,
          ),
          previousGranteeEventId: previousGrant.granteeEventId,
          previousExcludedCitizenIds: previousGrant.excludedCitizens.map(
            ({ citizenId }) => citizenId,
          ),
          previousCapabilityIds: previousGrant.capabilityIds,
          previousActionNames: previousGrant.actionNames,
          previousStartsAt: previousGrant.startsAt,
          previousEndsAt: previousGrant.endsAt,
        },
        createdById: actor.userId,
      },
    ]);

    if (input.operation === GrantOperation.Read)
      await signalAccessChange(
        context,
        grant.id,
        citizen.id,
        [...previousGrant.capabilityIds, ...fields.capabilityIds],
        previousGrant,
      );

    return toOwnShareGrant(grant);
  });
