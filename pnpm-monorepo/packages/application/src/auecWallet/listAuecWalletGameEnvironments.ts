import { CapabilityId } from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  listStateHistoryGameEnvironments,
  listStateHistoryGameEnvironmentsInputSchema,
  type StateHistoryGameEnvironments,
} from "../remoteControlProgram/index.js";

export const listAuecWalletGameEnvironmentsInputSchema =
  listStateHistoryGameEnvironmentsInputSchema.omit({ capability_id: true });

export type ListAuecWalletGameEnvironmentsInput = z.output<
  typeof listAuecWalletGameEnvironmentsInputSchema
>;

/**
 * The game environments of the wallet balance of one owner that the viewer
 * can read (see `listStateHistoryGameEnvironments()`)
 *
 * @throws ForbiddenError the errors of `listStateHistoryGameEnvironments()`
 */
export const listAuecWalletGameEnvironments = (
  context: ApplicationContext,
  actor: Actor,
  input: ListAuecWalletGameEnvironmentsInput,
): Promise<StateHistoryGameEnvironments> =>
  listStateHistoryGameEnvironments(context, actor, {
    ...input,
    capability_id: CapabilityId.WalletBalance,
  });
