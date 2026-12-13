import { CapabilityId } from "@sam-monorepo/domain";
import type * as z from "zod";
import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  listSharingOwners,
  readFeedEntries,
  renewWatchLease,
  renewWatchLeaseInputSchema,
  type ReadFeedEntriesInput,
} from "../remoteControlProgram/index.js";

/**
 * The use cases of the Log Analyzer, the consumer of `log_entries` (see "Log
 * Analyzer" of `docs/architecture/remote-control-program/README.md`). Each checks the
 * permission of the Log Analyzer, and then calls the use case of the Remote
 * Control Program, which applies its switch, its permission and the grants.
 */

/** @throws ForbiddenError without `logAnalyzer;read` */
const requireLogAnalyzerRead = (actor: Actor) => {
  requirePermission(actor, "logAnalyzer", "read");
};

/**
 * The entries that the viewer can read (see `readFeedEntries()`)
 *
 * @throws ForbiddenError without `logAnalyzer;read`, and the errors of
 * `readFeedEntries()`
 */
export const readLogAnalyzerEntries = async (
  context: ApplicationContext,
  actor: Actor,
  input: ReadFeedEntriesInput,
) => {
  requireLogAnalyzerRead(actor);
  return readFeedEntries(context, actor, input);
};

/**
 * The other owners whose entries the viewer can read now, with their grants
 * (see `listSharingOwners()`)
 *
 * @throws ForbiddenError without `logAnalyzer;read`, and the errors of
 * `listSharingOwners()`
 */
export const listLogAnalyzerSharingOwners = async (
  context: ApplicationContext,
  actor: Actor,
) => {
  requireLogAnalyzerRead(actor);
  return listSharingOwners(context, actor, {
    capability_id: CapabilityId.LogEntries,
  });
};

export const renewLogAnalyzerWatchLeaseInputSchema =
  renewWatchLeaseInputSchema.omit({ capability_id: true });

export type RenewLogAnalyzerWatchLeaseInput = z.output<
  typeof renewLogAnalyzerWatchLeaseInputSchema
>;

/**
 * The watch lease of `log_entries` (see `renewWatchLease()`). The check of
 * the permission at each renewal stops the delivery when the lease expires
 * after a removal of the permission.
 *
 * @throws ForbiddenError without `logAnalyzer;read`, and the errors of
 * `renewWatchLease()`
 */
export const renewLogAnalyzerWatchLease = async (
  context: ApplicationContext,
  actor: Actor,
  input: RenewLogAnalyzerWatchLeaseInput,
) => {
  requireLogAnalyzerRead(actor);
  return renewWatchLease(context, actor, {
    ...input,
    capability_id: CapabilityId.LogEntries,
  });
};
