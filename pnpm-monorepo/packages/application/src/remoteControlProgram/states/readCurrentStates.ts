import {
  isInVisibleTimeRange,
  MAXIMUM_WATCHED_OWNERS,
  ReadAccessRefusal,
  STATE_CAPABILITY_IDS,
  StateReadAccess,
  type CurrentState,
  type CurrentStatesSnapshot,
  type EffectiveReadAccess,
  type OwnerStateSnapshot,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewer } from "../access/loadReadAccess.js";
import { requireGrantedReadAccess } from "../access/requireGrantedReadAccess.js";
import {
  findNewestCurrentStates,
  hasOlderCapabilityVersion,
  parseCurrentState,
} from "./currentState.js";

export const readCurrentStatesInputSchema = z.object({
  /** For example the citizens of the positions of a lineup */
  owner_citizen_ids: z.array(idSchema).min(1).max(MAXIMUM_WATCHED_OWNERS),
  capability_ids: z
    .array(z.enum(STATE_CAPABILITY_IDS))
    .min(1)
    .max(STATE_CAPABILITY_IDS.length),
});

export type ReadCurrentStatesInput = z.output<
  typeof readCurrentStatesInputSchema
>;

/** Bounds the log record of a stored value that does not parse */
const MAXIMUM_LOGGED_ISSUES = 10;

const getStateKey = (ownerCitizenId: string, capabilityId: StateCapabilityId) =>
  JSON.stringify([ownerCitizenId, capabilityId]);

/**
 * A refusal other than `no_valid_grant` comes from the switch or from a
 * permission of the viewer, thus it applies to all owners
 *
 * @throws ForbiddenError with the message of the refusal
 */
const requireViewerAccess = (
  accessByOwnerCitizenId: ReadonlyMap<string, EffectiveReadAccess>,
) => {
  for (const access of accessByOwnerCitizenId.values())
    if (!access.isGranted && access.refusal !== ReadAccessRefusal.NoValidGrant)
      requireGrantedReadAccess(access);
};

/**
 * Reads the snapshot of the current states of some owners for a consumer,
 * for example the lineup status: one entry for each owner and capability, in
 * the order of the input, and the time of SAM at the read. The access is
 * loaded again for each read (principle 5): the viewer is the owner, or has a
 * valid grant of the owner for the capability. A grant gives only a value whose time of the
 * observation is in the validity of the grant (decision 8). Without access,
 * the entry has no state and does not tell whether a value exists.
 *
 * Of the values of the runtimes and the connectors of an owner, the newest
 * observation applies (see "Capabilities" of
 * `docs/remote-control-program/README.md`: only the gRPC connector supplies
 * states, thus the priority of the connectors has one entry). A stale value
 * is in the snapshot: the consumer shows its age. A current state of an
 * older capability version gives no value: the relay accepts only the
 * current version, thus such a state is from before the release of the
 * current version.
 *
 * Register the watch leases before the read, thus no change falls between
 * the snapshot and the first delivery.
 *
 * @throws ForbiddenError without a citizen, without
 * `remoteControlProgram;use`, for an admin who assumes the user, or when the
 * switch turned off the Remote Control Program (the message of
 * `RemoteControlProgramErrorMessage`). Admin mode replaces the permission,
 * but not a grant.
 */
export const readCurrentStates = (
  context: ApplicationContext,
  actor: Actor,
  input: ReadCurrentStatesInput,
): Promise<CurrentStatesSnapshot> =>
  withSpan(context, "readCurrentStates", async (span) => {
    const ownerCitizenIds = [...new Set(input.owner_citizen_ids)];
    const capabilityIds = [...new Set(input.capability_ids)];
    span.setAttributes({
      "remote_control_program.owner_count": ownerCitizenIds.length,
      "remote_control_program.capability_count": capabilityIds.length,
    });

    const accessByCapability = new Map(
      await Promise.all(
        capabilityIds.map(async (capabilityId) => {
          const { accessByOwnerCitizenId } = await loadReadAccessOfViewer(
            context,
            actor,
            { capabilityId, ownerCitizenIds },
          );
          requireViewerAccess(accessByOwnerCitizenId);
          return [capabilityId, accessByOwnerCitizenId] as const;
        }),
      ),
    );

    const grantedFilters = capabilityIds.flatMap((capabilityId) => {
      const grantedOwnerIds = ownerCitizenIds.filter(
        (ownerCitizenId) =>
          accessByCapability.get(capabilityId)?.get(ownerCitizenId)?.isGranted,
      );
      return grantedOwnerIds.length > 0
        ? [{ capabilityId, ownerIds: grantedOwnerIds }]
        : [];
    });

    const rows =
      grantedFilters.length > 0
        ? await findNewestCurrentStates(context.prisma, grantedFilters)
        : [];

    // The valid grants contain the current time, thus an older value is not visible when the newest value is not visible
    const newestStates = new Map<string, CurrentState>();
    for (const row of rows) {
      if (hasOlderCapabilityVersion(row)) continue;

      const result = parseCurrentState(row);
      if (!result.success) {
        // A stored value is no value. The log gets only the paths of the problems, never the value.
        context.log.warn("A stored current state does not match the catalog", {
          ownerCitizenId: row.ownerId,
          capabilityId: row.capabilityId,
          capabilityVersion: row.capabilityVersion,
          issuePaths: result.error.issues
            .slice(0, MAXIMUM_LOGGED_ISSUES)
            .map((issue) => issue.path.map(String).join(".")),
        });
        continue;
      }
      const state = result.data;

      const key = getStateKey(state.owner_id, state.capability_id);
      const access = accessByCapability
        .get(state.capability_id)
        ?.get(state.owner_id);
      if (
        !access?.isGranted ||
        !isInVisibleTimeRange(
          access.visibleTimeRange,
          new Date(state.observed_at),
        )
      )
        continue;

      newestStates.set(key, state);
    }

    const states = ownerCitizenIds.flatMap((ownerCitizenId) =>
      capabilityIds.map((capabilityId): OwnerStateSnapshot => {
        const isGranted =
          accessByCapability.get(capabilityId)?.get(ownerCitizenId)
            ?.isGranted === true;

        return {
          ownerId: ownerCitizenId,
          capabilityId,
          access: isGranted
            ? StateReadAccess.Granted
            : StateReadAccess.NotShared,
          state: isGranted
            ? (newestStates.get(getStateKey(ownerCitizenId, capabilityId)) ??
              null)
            : null,
        };
      }),
    );

    return { serverTime: context.now(), states };
  });
