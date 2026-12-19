import { CapabilityId } from "@sam-monorepo/domain";
import type * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  listStateFieldGameEnvironments,
  listStateFieldGameEnvironmentsInputSchema,
  type StateFieldGameEnvironments,
} from "../remoteControlProgram/index.js";
import { WALLET_BALANCE_FIELD_PATH } from "./readAuecWalletBalance.js";

export const listAuecWalletGameEnvironmentsInputSchema =
  listStateFieldGameEnvironmentsInputSchema.omit({
    capability_id: true,
    field_path: true,
  });

export type ListAuecWalletGameEnvironmentsInput = z.output<
  typeof listAuecWalletGameEnvironmentsInputSchema
>;

/**
 * The game environments of the wallet balance of one owner that the viewer
 * can read (see `listStateFieldGameEnvironments()`)
 *
 * @throws ForbiddenError the errors of `listStateFieldGameEnvironments()`
 */
export const listAuecWalletGameEnvironments = (
  context: ApplicationContext,
  actor: Actor,
  input: ListAuecWalletGameEnvironmentsInput,
): Promise<StateFieldGameEnvironments> =>
  listStateFieldGameEnvironments(context, actor, {
    ...input,
    capability_id: CapabilityId.WalletBalance,
    field_path: WALLET_BALANCE_FIELD_PATH,
  });
