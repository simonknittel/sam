import { EventSource, EventVisibility } from "@sam-monorepo/database/browser";
import {
  AccessItemKind,
  ACTIVE_CITIZEN_WHERE,
  AuditEventType,
  buildBriefingRootPageSeed,
  mapEventVisibilityToGrants,
  NotificationKind,
} from "@sam-monorepo/domain";
import { replaceAccessGrantsInTransaction } from "../access/accessGrantWrites.js";
import { lockAccessItem } from "../access/accessItemLock.js";
import {
  toAccessOwnerGrantData,
  writeAccessOwnerInTransaction,
} from "../access/accessOwner.js";
import {
  DiscordOutcome,
  type ApplicationContext,
  type DiscordScheduledEvent,
} from "../context.js";
import { callDiscord } from "../discord/callDiscord.js";
import { triggerNotificationsAfterSave } from "../notifications.js";
import { withSpan } from "../withSpan.js";
import { deleteCancelledDiscordEvents } from "./deleteCancelledDiscordEvents.js";
import { excludeAppPublishedEvents } from "./discordEventReconciliation.js";
import { buildEventChangeNotifications } from "./eventChangeNotifications.js";
import { syncDiscordParticipants } from "./syncDiscordParticipants.js";

export interface SyncDiscordEventsOutput {
  readonly fetchedEventCount: number;
  readonly skippedPublishedEventCount: number;
  readonly deletedEventCount: number;
  readonly createdEventCount: number;
  readonly updatedEventCount: number;
  /**
   * The existing events that got the citizen of their Discord creator (as
   * their owner, when they had none)
   */
  readonly linkedCreatorCount: number;
  /** The existing events that got their missing briefing root page */
  readonly seededBriefingCount: number;
  readonly addedParticipantCount: number;
  readonly removedParticipantCount: number;
  /** The participation rows that got the citizen of their Discord user */
  readonly linkedParticipantCount: number;
  readonly notificationsSent: boolean;
}

enum EventReconciliation {
  Created = "CREATED",
  Updated = "UPDATED",
  Unchanged = "UNCHANGED",
}

interface ReconcileDiscordEventOutput {
  readonly reconciliation: EventReconciliation;
  readonly linkedCreator: boolean;
  readonly seededBriefing: boolean;
  readonly notificationsSent: boolean;
}

const findAppPublishedDiscordIds = async (context: ApplicationContext) => {
  const events = await context.prisma.event.findMany({
    where: { discordPublishedId: { not: null } },
    select: { discordPublishedId: true },
  });

  return events.flatMap((event) =>
    event.discordPublishedId === null ? [] : [event.discordPublishedId],
  );
};

const findCitizenIdByDiscordId = async (
  context: ApplicationContext,
  discordId: string | null,
) => {
  if (discordId === null) return null;

  const citizen = await context.prisma.citizen.findFirst({
    where: {
      discordId,
      ...ACTIVE_CITIZEN_WHERE,
    },
    select: {
      id: true,
    },
  });

  return citizen?.id ?? null;
};

/** The Fisher–Yates shuffle */
const shuffle = <Item>(items: readonly Item[]): Item[] => {
  const shuffled = [...items];

  for (let index = shuffled.length - 1; index > 0; index--) {
    const otherIndex = Math.floor(Math.random() * (index + 1));
    const item = shuffled[index]!;
    shuffled[index] = shuffled[otherIndex]!;
    shuffled[otherIndex] = item;
  }

  return shuffled;
};

/**
 * The citizen of the Discord creator owns the event. The Discord creator
 * gives no rights by itself: without the citizen, the event has no owner. An
 * event from Discord is public: everyone with `event;read` sees it.
 */
const importDiscordEvent = async (
  context: ApplicationContext,
  scheduledEvent: DiscordScheduledEvent,
): Promise<ReconcileDiscordEventOutput> => {
  const createdById = await findCitizenIdByDiscordId(
    context,
    scheduledEvent.creatorId,
  );

  const event = await context.prisma.$transaction(async (transaction) => {
    const createdEvent = await transaction.event.create({
      data: {
        source: EventSource.DISCORD,
        discordId: scheduledEvent.id,
        discordCreatorId: scheduledEvent.creatorId,
        createdById,
        ...(createdById
          ? {
              accessGrants: {
                create: toAccessOwnerGrantData(
                  AccessItemKind.Event,
                  createdById,
                  null,
                ),
              },
            }
          : {}),
        name: scheduledEvent.name,
        startTime: scheduledEvent.startTime,
        endTime: scheduledEvent.endTime,
        description: scheduledEvent.description,
        location: scheduledEvent.location,
        discordImage: scheduledEvent.image,
        discordGuildId: scheduledEvent.guildId,
        wikiPages: {
          create: buildBriefingRootPageSeed(createdById),
        },
      },
      select: {
        id: true,
      },
    });

    await replaceAccessGrantsInTransaction(
      transaction,
      { kind: AccessItemKind.Event, id: createdEvent.id },
      mapEventVisibilityToGrants(EventVisibility.PUBLIC, []),
      null,
    );

    return createdEvent;
  });

  await context.audit.create([
    {
      type: AuditEventType.EVENT_IMPORTED_FROM_DISCORD,
      data: {
        eventId: event.id,
        discordId: scheduledEvent.id,
        name: scheduledEvent.name,
      },
      createdById: null,
    },
  ]);

  const notificationsSent = await triggerNotificationsAfterSave(context, [
    {
      type: NotificationKind.EventCreated,
      payload: { eventId: event.id, actorCitizenId: null },
    },
  ]);

  return {
    reconciliation: EventReconciliation.Created,
    linkedCreator: false,
    seededBriefing: false,
    notificationsSent,
  };
};

const reconcileDiscordEvent = async (
  context: ApplicationContext,
  scheduledEvent: DiscordScheduledEvent,
): Promise<ReconcileDiscordEventOutput> => {
  const existingEvent = await context.prisma.event.findUnique({
    where: {
      discordId: scheduledEvent.id,
    },
    select: {
      id: true,
      name: true,
      startTime: true,
      endTime: true,
      description: true,
      location: true,
      discordImage: true,
      discordCreatorId: true,
      createdById: true,
      wikiPages: {
        where: {
          parentId: null,
        },
        select: {
          id: true,
        },
        take: 1,
      },
    },
  });
  if (!existingEvent) return importDiscordEvent(context, scheduledEvent);

  /** A change of only the image sends no notification */
  const notifications = buildEventChangeNotifications(existingEvent.id, null, {
    startTime:
      existingEvent.startTime.getTime() !== scheduledEvent.startTime.getTime(),
    endTime:
      existingEvent.endTime?.getTime() !== scheduledEvent.endTime?.getTime(),
    details:
      existingEvent.name !== scheduledEvent.name ||
      existingEvent.description !== scheduledEvent.description ||
      existingEvent.location !== scheduledEvent.location,
  });
  const hasChange =
    notifications.length > 0 ||
    existingEvent.discordImage !== scheduledEvent.image;

  if (hasChange) {
    await context.prisma.event.update({
      where: {
        id: existingEvent.id,
      },
      data: {
        name: scheduledEvent.name,
        startTime: scheduledEvent.startTime,
        endTime: scheduledEvent.endTime,
        description: scheduledEvent.description,
        location: scheduledEvent.location,
        discordImage: scheduledEvent.image,
      },
      select: {
        id: true,
      },
    });

    await context.audit.create([
      {
        type: AuditEventType.EVENT_UPDATED_FROM_DISCORD,
        data: {
          eventId: existingEvent.id,
          discordId: scheduledEvent.id,
          name: scheduledEvent.name,
        },
        createdById: null,
      },
    ]);
  }

  const notificationsSent = await triggerNotificationsAfterSave(
    context,
    notifications,
  );

  /**
   * The citizen of the Discord creator can come after the import of the
   * event. Thus each run looks for it again. It becomes the owner only of an
   * event without one: a transferred owner stays. As after a transfer, the
   * new owner keeps no own citizen grant.
   */
  let linkedCreator = false;
  if (existingEvent.createdById === null) {
    const createdById = await findCitizenIdByDiscordId(
      context,
      existingEvent.discordCreatorId,
    );

    if (createdById) {
      const item = {
        kind: AccessItemKind.Event,
        id: existingEvent.id,
      } as const;

      await context.prisma.$transaction(async (transaction) => {
        await transaction.event.update({
          where: { id: existingEvent.id },
          data: { createdById },
          select: { id: true },
        });
        /**
         * The owner is read again after the lock, thus an owner that a
         * transfer set after the load of the event stays
         */
        const current = await lockAccessItem(transaction, item);
        if (current?.ownerId === null)
          await writeAccessOwnerInTransaction(transaction, item, {
            previousOwnerId: null,
            ownerId: createdById,
            createdById: null,
          });
      });
      linkedCreator = true;
    }
  }

  const seededBriefing = existingEvent.wikiPages.length === 0;
  if (seededBriefing) {
    await context.prisma.wikiPage.create({
      data: {
        ...buildBriefingRootPageSeed(
          await findCitizenIdByDiscordId(
            context,
            existingEvent.discordCreatorId,
          ),
        ),
        eventId: existingEvent.id,
      },
    });
  }

  return {
    reconciliation: hasChange
      ? EventReconciliation.Updated
      : EventReconciliation.Unchanged,
    linkedCreator,
    seededBriefing,
    notificationsSent,
  };
};

export const syncDiscordEvents = (
  context: ApplicationContext,
): Promise<SyncDiscordEventsOutput> =>
  withSpan(context, "syncDiscordEvents", async () => {
    /**
     * The sync ignores each scheduled event that the app published itself:
     * those events are app rows in the database already, and the app keeps
     * them up to date from its side.
     *
     * The sync reads the published ids before and after the fetch and uses
     * both reads, because each order alone loses a race. An event that the
     * app publishes after the read would not be excluded. An event that the
     * app unpublishes after the read would be excluded by a later read, but
     * the fetch gave it already. In both cases the sync would import a
     * duplicate. In the second case the participant sync would also read a
     * scheduled event that does not exist, and stop the run.
     */
    const publishedIdsBeforeFetch = await findAppPublishedDiscordIds(context);
    const fetchResult = await callDiscord(context, (gateway) =>
      gateway.listScheduledEvents(),
    );
    if (fetchResult.outcome !== DiscordOutcome.Success)
      throw new Error("Failed to read the scheduled events from Discord");
    const publishedIdsAfterFetch = await findAppPublishedDiscordIds(context);

    const ownScheduledEvents = excludeAppPublishedEvents(
      fetchResult.data,
      new Set([...publishedIdsBeforeFetch, ...publishedIdsAfterFetch]),
    );

    /**
     * When a rate limit of Discord stops the run, the sync skips the events
     * after the stop. A random order prevents that the same events are
     * skipped on each run.
     */
    const scheduledEvents = shuffle(ownScheduledEvents);

    const deletion = await deleteCancelledDiscordEvents(
      context,
      scheduledEvents,
    );

    let createdEventCount = 0;
    let updatedEventCount = 0;
    let linkedCreatorCount = 0;
    let seededBriefingCount = 0;
    let addedParticipantCount = 0;
    let removedParticipantCount = 0;
    let linkedParticipantCount = 0;
    let notificationsSent = deletion.notificationsSent;

    for (const scheduledEvent of scheduledEvents) {
      const reconciliation = await reconcileDiscordEvent(
        context,
        scheduledEvent,
      );
      if (reconciliation.reconciliation === EventReconciliation.Created)
        createdEventCount += 1;
      if (reconciliation.reconciliation === EventReconciliation.Updated)
        updatedEventCount += 1;
      if (reconciliation.linkedCreator) linkedCreatorCount += 1;
      if (reconciliation.seededBriefing) seededBriefingCount += 1;
      notificationsSent &&= reconciliation.notificationsSent;

      const participants = await syncDiscordParticipants(
        context,
        scheduledEvent,
      );
      if (participants) {
        addedParticipantCount += participants.addedCount;
        removedParticipantCount += participants.removedCount;
        linkedParticipantCount += participants.linkedCount;
        notificationsSent &&= participants.notificationsSent;
      }
    }

    return {
      fetchedEventCount: fetchResult.data.length,
      skippedPublishedEventCount:
        fetchResult.data.length - ownScheduledEvents.length,
      deletedEventCount: deletion.deletedEventCount,
      createdEventCount,
      updatedEventCount,
      linkedCreatorCount,
      seededBriefingCount,
      addedParticipantCount,
      removedParticipantCount,
      linkedParticipantCount,
      notificationsSent,
    };
  });
