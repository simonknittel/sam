import {
  getVisibleTimeRanges,
  isInVisibleTimeRanges,
  MAXIMUM_WATCHED_OWNERS,
  STATE_CAPABILITY_IDS,
  StateReadAccess,
  type CurrentState,
  type CurrentStatesSnapshot,
  type OwnerStateSnapshot,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { idSchema } from "../../pagination.js";
import { withSpan } from "../../withSpan.js";
import { loadReadAccessOfViewer } from "../access/loadReadAccess.js";
import { requireViewerReadAccess } from "../access/requireViewerReadAccess.js";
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
 * Reads the snapshot of the current states of some owners for a consumer,
 * for example the lineup status: one entry for each owner and capability, in
 * the order of the input, and the time of SAM at the read. The access is
 * loaded again for each read (principle 5), with one query for the grants of
 * all capabilities: the viewer is the owner, or a valid grant of the owner
 * gives the time of the observation of the value (decision 30). An entry
 * with access gives the end of the live access. Without access, the entry
 * has no state and does not tell whether a value exists.
 *
 * Of the values of the runtimes and the connectors of an owner, the newest
 * observation applies (see "Capabilities" of
 * `docs/architecture/remote-control-program/README.md`: only the gRPC connector supplies
 * states, thus the priority of the connectors has one entry). A stale value
 * is in the snapshot: the consumer shows its age. A current state of an
 * older capability version gives no value: the relay accepts only the
 * current version, thus such a state is from before the release of the
 * current version.
 *
 * The consumers call it through `watchCurrentStates()`, which renews the
 * watch leases before the read, thus no change falls between the snapshot
 * and the first delivery.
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
    const now = context.now();
    const ownerCitizenIds = [...new Set(input.owner_citizen_ids)];
    const capabilityIds = [...new Set(input.capability_ids)];
    span.setAttributes({
      "remote_control_program.owner_count": ownerCitizenIds.length,
      "remote_control_program.capability_count": capabilityIds.length,
    });

    const { accessByCapabilityId: accessByCapability } =
      await loadReadAccessOfViewer(context, actor, {
        capabilityIds,
        ownerCitizenIds,
      });
    for (const accessByOwnerCitizenId of accessByCapability.values())
      requireViewerReadAccess(accessByOwnerCitizenId);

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

    // Only the newest value counts: when the grants hide it, the entry has no state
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
        !isInVisibleTimeRanges(
          getVisibleTimeRanges(access, now),
          new Date(state.observed_at),
        )
      )
        continue;

      newestStates.set(key, state);
    }

    const states = ownerCitizenIds.flatMap((ownerCitizenId) =>
      capabilityIds.map((capabilityId): OwnerStateSnapshot => {
        const access = accessByCapability
          .get(capabilityId)
          ?.get(ownerCitizenId);
        if (!access?.isGranted)
          return {
            ownerId: ownerCitizenId,
            capabilityId,
            access: StateReadAccess.NotShared,
            state: null,
            accessEndsAt: null,
          };

        return {
          ownerId: ownerCitizenId,
          capabilityId,
          access: StateReadAccess.Granted,
          state:
            newestStates.get(getStateKey(ownerCitizenId, capabilityId)) ?? null,
          accessEndsAt: access.liveTimeRange?.end ?? null,
        };
      }),
    );

    return { serverTime: now, states };
  });
