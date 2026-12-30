import type { ApplicationContext } from "../context.js";

export interface ActiveGrant {
  readonly userId: string;
  readonly clientId: string;
  readonly scope: string;
  /** The URL of the resource */
  readonly resource: string;
}

/** Null for a grant that does not exist or is revoked */
export const findActiveGrant = async (
  { prisma }: ApplicationContext,
  grantId: string,
): Promise<ActiveGrant | null> =>
  prisma.oAuthGrant.findFirst({
    where: { id: grantId, revokedAt: null },
    select: { userId: true, clientId: true, scope: true, resource: true },
  });
