import {
  AuditEventType,
  NOTIFICATION_DEFINITIONS,
  NOTIFICATION_KINDS,
  type NotificationDefinition,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";

/** The kinds with a relevance time (`relevanceMinutes` of the definition) */
const RELEVANCE_MINUTES_BY_KIND = NOTIFICATION_KINDS.flatMap((kind) => {
  const { relevanceMinutes }: NotificationDefinition =
    NOTIFICATION_DEFINITIONS[kind];

  return relevanceMinutes === undefined ? [] : [{ kind, relevanceMinutes }];
});

const MILLISECONDS_PER_MINUTE = 60 * 1000;

export interface ArchiveIrrelevantOnSiteNotificationsOutput {
  readonly archivedCount: number;
}

/**
 * Their read state does not change: the citizen can find them in the archive
 * and restore them.
 *
 * The job runs one time each day, thus a notification can stay in the inbox up
 * to one day too long. A browser that shows it keeps it until its next read.
 */
export const archiveIrrelevantOnSiteNotifications = (
  context: ApplicationContext,
): Promise<ArchiveIrrelevantOnSiteNotificationsOutput> =>
  withSpan(context, "archiveIrrelevantOnSiteNotifications", async () => {
    const now = context.now();

    const { count: archivedCount } =
      await context.prisma.onSiteNotification.updateMany({
        where: {
          archivedAt: null,
          OR: RELEVANCE_MINUTES_BY_KIND.map(({ kind, relevanceMinutes }) => ({
            notificationType: kind,
            createdAt: {
              lt: new Date(
                now.getTime() - relevanceMinutes * MILLISECONDS_PER_MINUTE,
              ),
            },
          })),
        },
        data: {
          archivedAt: now,
        },
      });

    if (archivedCount > 0)
      await context.audit.create([
        {
          type: AuditEventType.IRRELEVANT_ON_SITE_NOTIFICATIONS_ARCHIVED,
          data: { count: archivedCount },
          createdById: null,
        },
      ]);

    return { archivedCount };
  });
