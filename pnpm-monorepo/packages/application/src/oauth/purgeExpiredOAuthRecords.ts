import { AuditEventType } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS } from "./constants.js";
import { resetStaleGrantAdminModes } from "./resetStaleGrantAdminModes.js";

export interface PurgeExpiredOAuthRecordsOutput {
  /** The codes, the refresh tokens and the other short-lived records */
  readonly recordCount: number;
  readonly grantCount: number;
  /** With its own audit events */
  readonly adminModeResetCount: number;
}

/**
 * A used code and a used refresh token stay until their expiry, thus their
 * reuse still revokes the grant. A grant goes when it has no record: an
 * abandoned or failed authorization, a revoked grant, or a grant whose tokens
 * all expired. A grant that did something stays, because the system log shows
 * its client.
 */
export const purgeExpiredOAuthRecords = (
  context: ApplicationContext,
): Promise<PurgeExpiredOAuthRecordsOutput> =>
  withSpan(context, "purgeExpiredOAuthRecords", async () => {
    const now = context.now();
    const { count: recordCount } =
      await context.prisma.oAuthProviderRecord.deleteMany({
        where: { expiresAt: { lt: now } },
      });

    // A grant without a refresh token can be in the redemption of its code.
    // The code expires 10 minutes after the creation of the grant, thus an
    // older grant cannot get a refresh token anymore.
    const grantCutoff = new Date(
      now.getTime() - AUTHORIZATION_CODE_LIFETIME_IN_MILLISECONDS,
    );
    const { count: grantCount } = await context.prisma.oAuthGrant.deleteMany({
      where: {
        createdAt: { lt: grantCutoff },
        providerRecords: { none: {} },
        auditEvents: { none: {} },
      },
    });

    const counts = { recordCount, grantCount };

    if (recordCount > 0 || grantCount > 0)
      await context.audit.create([
        {
          type: AuditEventType.OAUTH_RECORDS_PURGED_V2,
          data: counts,
          createdById: null,
        },
      ]);

    const adminModeResetCount = await resetStaleGrantAdminModes(context);

    return { ...counts, adminModeResetCount };
  });
