import { announceContentSchema, RuntimeKind } from "@sam-monorepo/domain";
import * as z from "zod";
import { dateCodec } from "../dateTime.js";
import { idSchema } from "../pagination.js";

/** An OAuth grant of the desktop companion */
export const desktopCompanionSignInSchema = z.object({
  id: z.string(),
  /** The user agent of the browser of the consent: it tells the device */
  userAgent: z.string().nullable(),
  /** The time of the consent */
  createdAt: dateCodec,
  /**
   * The runtimes that are online with a connection token of this sign-in, the
   * most recent connections first. Empty while the desktop companion of this
   * sign-in is offline. `RELAY_LIMITS.maximumRuntimesPerOwner` limits the list.
   */
  onlineRuntimes: z.array(
    z.object({
      runtimeId: z.string(),
      kind: z.enum(RuntimeKind),
      runtimeVersion: z.string(),
      connectedAt: dateCodec,
      leaseExpiresAt: dateCodec,
      announcement: announceContentSchema.nullable(),
    }),
  ),
});

export type DesktopCompanionSignIn = z.output<
  typeof desktopCompanionSignInSchema
>;

export const ownDesktopCompanionSignInsSchema = z.object({
  /** The newest first */
  signIns: z.array(desktopCompanionSignInSchema),
});

export type OwnDesktopCompanionSignIns = z.output<
  typeof ownDesktopCompanionSignInsSchema
>;

export const revokeOwnDesktopCompanionSignInInputSchema = z.object({
  grant_id: idSchema,
});

export const revokeOwnDesktopCompanionSignInOutputSchema = z.object({
  /** False when the sign-in had ended already: nothing changed */
  isChanged: z.boolean(),
});

export type RevokeOwnDesktopCompanionSignInOutput = z.output<
  typeof revokeOwnDesktopCompanionSignInOutputSchema
>;
