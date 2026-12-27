import {
  AuditEventType,
  GrantOperation,
  lockCitizen,
} from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ConflictError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import {
  createActiveOwnShareGrantWhere,
  MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER,
  OWN_SHARE_GRANT_SELECT,
  toOwnShareGrant,
  type OwnShareGrant,
} from "./ownShareGrant.js";
import { ShareGrantErrorMessage } from "./shareGrantErrors.js";
import {
  toShareGrantFields,
  type CreateShareGrantInput,
} from "./shareGrantFields.js";
import { signalAccessChange } from "./signalAccessChange.js";

/**
 * The owner (the actor) shares capabilities with a grantee (see "Remote
 * access layer" of `docs/architecture/remote-control-program/README.md`): a live grant or
 * a history grant of states and feeds (decision 30), or a grant for actions
 * of the selected game actions (decision 67) with the fields of a live
 * grant. A preset starts now. A custom validity of a
 * live grant can start in the past, inside the live window (decision 8). The
 * event of the grantee kind "event_participants" is an event of
 * `createShareableEventWhere()` that did not end, and the end of the preset
 * until the end of the event is a copy of the end of the event. Writes
 * `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5`. The grantees of a live
 * grant who already watch the owner get `ACCESS_CHANGED_EVENT_NAME`, thus their
 * consumers of the states show the values at once.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, or
 * for an admin who assumes the user (`RemoteControlProgramErrorMessage`)
 * @throws ValidationError the errors of `toShareGrantFields()`
 * @throws ConflictError when the owner has
 * `MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER` active grants
 * (`ShareGrantErrorMessage.TooManyActiveGrants`)
 */
export const createShareGrant = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateShareGrantInput,
): Promise<OwnShareGrant> =>
  withSpan(context, "createShareGrant", async () => {
    const citizen = requireRemoteControlProgramUse(actor);
    const now = context.now();
    const fields = await toShareGrantFields(
      context,
      actor,
      citizen.id,
      input,
      now,
      null,
    );
    const { granteeRoleIds, excludedCitizenIds, ...columns } = fields;

    const grant = await context.prisma.$transaction(async (transaction) => {
      // Two parallel creations of one owner wait for each other, thus they cannot both pass the limit
      await lockCitizen(transaction, citizen.id);

      const activeGrantCount = await transaction.shareGrant.count({
        where: createActiveOwnShareGrantWhere(citizen.id, now),
      });
      if (activeGrantCount >= MAXIMUM_ACTIVE_SHARE_GRANTS_PER_OWNER)
        throw new ConflictError(ShareGrantErrorMessage.TooManyActiveGrants);

      return transaction.shareGrant.create({
        data: {
          ownerId: citizen.id,
          ...columns,
          granteeRoles: {
            create: granteeRoleIds.map((roleId) => ({ roleId })),
          },
          excludedCitizens: {
            create: excludedCitizenIds.map((citizenId) => ({ citizenId })),
          },
        },
        select: OWN_SHARE_GRANT_SELECT,
      });
    });

    await context.audit.create([
      {
        type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5,
        data: { grantId: grant.id, ownerCitizenId: citizen.id, ...fields },
        createdById: actor.userId,
      },
    ]);

    if (input.operation === GrantOperation.Read)
      await signalAccessChange(
        context,
        grant.id,
        citizen.id,
        fields.capabilityIds,
      );

    return toOwnShareGrant(grant);
  });
