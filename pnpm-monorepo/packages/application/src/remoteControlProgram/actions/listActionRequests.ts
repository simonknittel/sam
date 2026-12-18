import type { Prisma } from "@sam-monorepo/database/client";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import {
  cursorSchema,
  idSchema,
  pageLimitSchema,
  paginateByDatabaseCursor,
} from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { requireRemoteControlProgramCitizen } from "../access/remoteControlProgramPermissions.js";
import {
  ACTION_REQUEST_ENTRY_SELECT,
  toActionRequestEntry,
  type ActionRequestEntry,
} from "./actionRequestEntry.js";

export const listActionRequestsInputSchema = z.object({
  owner_citizen_id: idSchema.describe(
    "The owner of the runtimes. The own citizen: all requests to the own runtimes, also the requests of other citizens. A different citizen: only the own requests to this citizen.",
  ),
  limit: pageLimitSchema,
  cursor: cursorSchema.optional(),
});

export type ListActionRequestsInput = z.output<
  typeof listActionRequestsInputSchema
>;

export interface ActionRequestPage {
  /** The newest requests first */
  readonly requests: ActionRequestEntry[];
  /** The `cursor` of the next page. Null: the last page. */
  readonly nextCursor: string | null;
}

/**
 * One page of the action log (see "Action log" of
 * `docs/architecture/remote-control-program/README.md`), the newest requests
 * first. The owner reads all requests to the own runtimes: the requests of
 * the owner and of the citizens with a grant, also the refused requests. A
 * different citizen reads only the own requests to the owner. It needs no
 * permission and no grant, like `listOwnShareGrants()`: each citizen reads
 * only the requests that concern the own citizen, also after the end of a
 * grant or of the permission.
 *
 * @throws ForbiddenError without a citizen, or for an admin who assumes the
 * user (`RemoteControlProgramErrorMessage`)
 * @throws ValidationError for an unknown cursor
 */
export const listActionRequests = (
  context: ApplicationContext,
  actor: Actor,
  input: ListActionRequestsInput,
): Promise<ActionRequestPage> =>
  withSpan(context, "listActionRequests", async () => {
    const citizen = requireRemoteControlProgramCitizen(actor);
    const where: Prisma.RemoteControlProgramActionRequestWhereInput =
      input.owner_citizen_id === citizen.id
        ? { ownerId: citizen.id }
        : { ownerId: input.owner_citizen_id, requesterId: citizen.id };

    const page = await paginateByDatabaseCursor(
      { cursor: input.cursor, pageSize: input.limit },
      (cursorArguments) =>
        context.prisma.remoteControlProgramActionRequest.findMany({
          where,
          orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
          select: ACTION_REQUEST_ENTRY_SELECT,
          ...cursorArguments,
        }),
      async (id) =>
        (await context.prisma.remoteControlProgramActionRequest.count({
          where: { AND: [where, { id }] },
        })) > 0,
    );

    return {
      requests: page.items.map(toActionRequestEntry),
      nextCursor: page.nextCursor,
    };
  });
