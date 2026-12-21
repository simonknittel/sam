import { Prisma } from "@sam-monorepo/database/client";
import {
  lockCitizen,
  RELAY_LIMITS,
  runtimeIdSchema,
  RuntimeKind,
  runtimeVersionSchema,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { requireRemoteControlProgramOn } from "../access/remoteControlProgramPermissions.js";
import {
  OWN_RUNTIME_SELECT,
  toOwnRuntime,
  type OwnRuntime,
} from "./ownRuntime.js";
import { requireRuntimeBelowLimit } from "./runtimeLimit.js";

/** The fields of the `hello` and of the token of the connection */
export const claimRuntimePresenceInputSchema = z.object({
  runtime_id: runtimeIdSchema,
  runtime_kind: z.enum(RuntimeKind),
  runtime_version: runtimeVersionSchema,
  /**
   * The OAuth grant of the token of the desktop companion
   * (`RuntimeConnection.oauthGrantId`). Null for a browser runtime.
   */
  oauth_grant_id: idSchema.nullable(),
});

export type ClaimRuntimePresenceInput = z.output<
  typeof claimRuntimePresenceInputSchema
>;

/**
 * Makes a runtime of the actor present when its connection opens: it writes
 * the kind and the version of the runtime from the `hello` and the OAuth grant
 * of the token, removes the announcement of the previous connection, and
 * starts the lease of the presence. The relay service calls it after
 * `authenticateRuntimeConnection()`, and then replaces the open connection of
 * the same runtime with the new connection. A refusal writes nothing, thus it
 * does not change the presence of an open connection of the same runtime.
 * `connectedAt` of the result identifies the lease of the connection (see
 * `endRuntimeLease()`).
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, or
 * when the switch of the full Remote Control Program is off
 * (`RemoteControlProgramErrorMessage.ProgramTurnedOff`)
 * @throws ConflictError when the owner has `RELAY_LIMITS.maximumRuntimesPerOwner`
 * other runtimes online (`RemoteControlProgramErrorMessage.TooManyRuntimes`)
 */
export const claimRuntimePresence = (
  context: ApplicationContext,
  actor: Actor,
  input: ClaimRuntimePresenceInput,
): Promise<OwnRuntime> =>
  withSpan(context, "claimRuntimePresence", async () => {
    const citizen = await requireRemoteControlProgramOn(context, actor);
    const now = context.now();
    const fields = {
      kind: input.runtime_kind,
      runtimeVersion: input.runtime_version,
      oauthGrantId: input.oauth_grant_id,
      announcement: Prisma.DbNull,
      connectedAt: now,
      leaseExpiresAt: new Date(
        now.getTime() + RELAY_LIMITS.presenceLeaseMilliseconds,
      ),
    };

    const runtime = await context.prisma.$transaction(async (transaction) => {
      // Two parallel claims of one owner wait for each other, thus they cannot both pass the limit
      await lockCitizen(transaction, citizen.id);
      await requireRuntimeBelowLimit(transaction, {
        ownerCitizenId: citizen.id,
        runtimeId: input.runtime_id,
        now,
      });

      return transaction.remoteControlProgramRuntime.upsert({
        where: {
          ownerId_runtimeId: {
            ownerId: citizen.id,
            runtimeId: input.runtime_id,
          },
        },
        create: { ...fields, ownerId: citizen.id, runtimeId: input.runtime_id },
        update: fields,
        select: OWN_RUNTIME_SELECT,
      });
    });

    return toOwnRuntime(runtime, now);
  });
