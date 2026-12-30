import { requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

export interface AuditEventClient {
  readonly connectionId: string;
  /** The client gave this name itself */
  readonly name: string;
  /** The name that the user gave the client */
  readonly customName: string | null;
  readonly userName: string | null;
}

/** The connected clients with an event, the newest connection first */
export const listAuditEventClients = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<AuditEventClient[]> => {
  requirePermission(actor, "systemLog", "read");

  const grants = await context.prisma.oAuthGrant.findMany({
    where: { auditEvents: { some: {} } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      clientName: true,
      customName: true,
      user: { select: { name: true } },
    },
  });

  return grants.map(({ id, clientName, customName, user }) => ({
    connectionId: id,
    name: clientName,
    customName,
    userName: user.name,
  }));
};
