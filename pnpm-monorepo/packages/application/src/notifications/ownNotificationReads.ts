import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";

export const countOwnUnreadOnSiteNotifications = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<number> => {
  if (!actor.citizen) return 0;

  return context.prisma.onSiteNotification.count({
    where: {
      citizenId: actor.citizen.id,
      readAt: null,
      archivedAt: null,
    },
  });
};

export interface OwnWebPushSubscription {
  readonly id: string;
  readonly createdAt: Date;
  readonly userAgent: string | null;
  /** Identifies the browser, which knows the endpoint of its subscription */
  readonly endpoint: string;
}

export const listOwnWebPushSubscriptions = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<OwnWebPushSubscription[]> => {
  if (!actor.citizen) return [];

  return context.prisma.webPushSubscription.findMany({
    where: {
      citizenId: actor.citizen.id,
    },
    select: {
      id: true,
      createdAt: true,
      userAgent: true,
      endpoint: true,
    },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
  });
};
