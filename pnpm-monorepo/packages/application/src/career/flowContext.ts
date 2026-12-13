import type { Prisma } from "@sam-monorepo/database/client";
import { FLOW_ACCESS, resolveAccess } from "@sam-monorepo/domain";
import * as z from "zod";
import {
  ACCESS_GRANT_SELECT,
  toAccessGrants,
  type AccessGrantRow,
} from "../access/accessGrantRows.js";
import { toAccessViewer } from "../access/accessViewer.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";

/**
 * The id of a flow: a cuid2, but some flows of the production database have a
 * UUID
 */
export const flowIdSchema = z.union([idSchema, z.uuid()]);

const FLOW_CONTEXT_SELECT = {
  id: true,
  name: true,
  slug: true,
  position: true,
  createdAt: true,
  createdById: true,
  updatedAt: true,
  updatedById: true,
  deletedAt: true,
  deletedById: true,
  accessGrants: { select: ACCESS_GRANT_SELECT },
} as const satisfies Prisma.FlowSelect;

export interface ResolvedFlowPermissions {
  readonly canRead: boolean;
  readonly canUpdate: boolean;
}

export type FlowContextFlow = Prisma.FlowGetPayload<{
  select: typeof FLOW_CONTEXT_SELECT;
}>;

export interface FlowContext {
  /** The flows that are not soft-deleted, in display order */
  flows: FlowContextFlow[];
  /**
   * Only the flows that are not deleted: a deleted flow releases its slug,
   * thus a slug identifies at most one live flow but any number of deleted
   * ones.
   */
  flowsBySlug: Map<string, FlowContextFlow>;
  permissions: Map<string, ResolvedFlowPermissions>;
}

/** The access of the actor to one flow (see `FLOW_ACCESS`) */
export const resolveFlowPermissionsOfActor = (
  actor: Actor,
  flow: {
    readonly deletedAt: Date | null;
    readonly accessGrants: readonly AccessGrantRow[];
  },
): ResolvedFlowPermissions => {
  const { canView, canEdit } = resolveAccess({
    configuration: FLOW_ACCESS,
    item: {
      ownerId: null,
      deletedAt: flow.deletedAt,
      grants: toAccessGrants(flow.accessGrants),
    },
    viewer: toAccessViewer(actor, FLOW_ACCESS),
  });

  return { canRead: canView, canUpdate: canEdit };
};

/**
 * No permission check: gives all flows with the effective permissions of the
 * actor. The management pages have their own reads (see
 * `findManageableFlows()`).
 */
export const loadFlowContext = async (
  context: Pick<ApplicationContext, "prisma">,
  actor: Actor,
): Promise<FlowContext> => {
  const allFlows = await context.prisma.flow.findMany({
    select: FLOW_CONTEXT_SELECT,
    orderBy: [{ position: "asc" }, { name: "asc" }],
  });

  const flows = allFlows.filter((flow) => flow.deletedAt === null);

  return {
    flows,
    flowsBySlug: new Map(flows.map((flow) => [flow.slug, flow])),
    permissions: new Map(
      allFlows.map((flow) => [
        flow.id,
        resolveFlowPermissionsOfActor(actor, flow),
      ]),
    ),
  };
};

export const listReadableFlows = (
  flowContext: FlowContext,
): FlowContextFlow[] =>
  flowContext.flows.filter(
    (flow) => flowContext.permissions.get(flow.id)?.canRead,
  );
