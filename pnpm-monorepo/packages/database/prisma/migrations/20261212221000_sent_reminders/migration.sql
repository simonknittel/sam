-- One row for each sent reminder of the reminder registry of the application
-- package. The migration also marks the reminders that the reminder jobs of
-- the release before sent, so that the new jobs do not send them again. It
-- can run again: each statement skips what exists.

-- CreateTable
CREATE TABLE IF NOT EXISTS "SentReminder" (
    "id" TEXT NOT NULL,
    "reminderKey" TEXT NOT NULL,
    "occurrenceKey" TEXT NOT NULL,
    "taskId" TEXT,
    "penaltyEntryId" TEXT,
    "eventId" TEXT,
    "profitDistributionCycleId" TEXT,
    "citizenId" TEXT,
    "sentAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SentReminder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SentReminder_taskId_reminderKey_occurrenceKey_key" ON "SentReminder"("taskId", "reminderKey", "occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SentReminder_penaltyEntryId_reminderKey_occurrenceKey_key" ON "SentReminder"("penaltyEntryId", "reminderKey", "occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SentReminder_eventId_reminderKey_occurrenceKey_key" ON "SentReminder"("eventId", "reminderKey", "occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SentReminder_profitDistributionCycleId_reminderKey_occurren_key" ON "SentReminder"("profitDistributionCycleId", "reminderKey", "occurrenceKey");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "SentReminder_citizenId_reminderKey_occurrenceKey_key" ON "SentReminder"("citizenId", "reminderKey", "occurrenceKey");

-- Exactly one source column
ALTER TABLE "SentReminder" DROP CONSTRAINT IF EXISTS "SentReminder_source_check";
ALTER TABLE "SentReminder" ADD CONSTRAINT "SentReminder_source_check" CHECK (num_nonnulls("taskId", "penaltyEntryId", "eventId", "profitDistributionCycleId", "citizenId") = 1);

-- AddForeignKey
ALTER TABLE "SentReminder" DROP CONSTRAINT IF EXISTS "SentReminder_taskId_fkey";
ALTER TABLE "SentReminder" ADD CONSTRAINT "SentReminder_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentReminder" DROP CONSTRAINT IF EXISTS "SentReminder_penaltyEntryId_fkey";
ALTER TABLE "SentReminder" ADD CONSTRAINT "SentReminder_penaltyEntryId_fkey" FOREIGN KEY ("penaltyEntryId") REFERENCES "PenaltyEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentReminder" DROP CONSTRAINT IF EXISTS "SentReminder_eventId_fkey";
ALTER TABLE "SentReminder" ADD CONSTRAINT "SentReminder_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentReminder" DROP CONSTRAINT IF EXISTS "SentReminder_profitDistributionCycleId_fkey";
ALTER TABLE "SentReminder" ADD CONSTRAINT "SentReminder_profitDistributionCycleId_fkey" FOREIGN KEY ("profitDistributionCycleId") REFERENCES "ProfitDistributionCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SentReminder" DROP CONSTRAINT IF EXISTS "SentReminder_citizenId_fkey";
ALTER TABLE "SentReminder" ADD CONSTRAINT "SentReminder_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- The backfill: only the reminders that the old jobs surely sent, with the
-- keys of the reminder registry. The old jobs ran every 15 minutes, and each
-- run sent the reminders of a window of 15 minutes. A reminder that the old
-- jobs can still send gets no row: the new jobs send it in its catch-up time,
-- maybe a second time. Thus the switch loses no reminder, and only the
-- reminders around the switch can go out twice. `sentAt` is the time of the
-- migration.
-- The ids have the pattern of the ids of the Prisma client (lowercase letters
-- and digits, at most 32 characters). An occurrence key of a date and time is
-- the value of `Date.prototype.toISOString()`, the key of a calendar day is
-- "YYYY-MM-DD" in the time zone of the organization.

-- Task deadline: 24 hours before the expiry. The old job sent it in the last
-- run before this time (up to 15 minutes before it).
INSERT INTO "SentReminder" ("id", "reminderKey", "occurrenceKey", "taskId")
SELECT replace(gen_random_uuid()::text, '-', ''), 'task_deadline', to_char("expiresAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), "id"
FROM "Task"
WHERE "expiresAt" IS NOT NULL AND "expiresAt" - interval '24 hours' < now()
ON CONFLICT DO NOTHING;

-- Penalty entry expiry: after the expiry (an entry still counts at the time of
-- its expiry). The old job sent it in the first run after the expiry (up to
-- 15 minutes after it).
INSERT INTO "SentReminder" ("id", "reminderKey", "occurrenceKey", "penaltyEntryId")
SELECT replace(gen_random_uuid()::text, '-', ''), 'penalty_entry_expiry', to_char("expiresAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), "id"
FROM "PenaltyEntry"
WHERE "expiresAt" IS NOT NULL AND "expiresAt" < now() - interval '15 minutes'
ON CONFLICT DO NOTHING;

-- Event starting: before the start. The old job sent it in the last run
-- before the start (up to 15 minutes before it).
INSERT INTO "SentReminder" ("id", "reminderKey", "occurrenceKey", "eventId")
SELECT replace(gen_random_uuid()::text, '-', ''), 'event_starting', to_char("startTime" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), "id"
FROM "Event"
WHERE "startTime" < now()
ON CONFLICT DO NOTHING;

-- Morning event reminder: at 07:30 of the day of the event. An event that
-- starts before 07:30 belongs to the day before. The old job sent it in the
-- first run after 07:30 (up to 15 minutes after it).
INSERT INTO "SentReminder" ("id", "reminderKey", "occurrenceKey", "eventId")
SELECT replace(gen_random_uuid()::text, '-', ''), 'event_morning', to_char("reminderDay", 'YYYY-MM-DD'), "id"
FROM (
    SELECT "id", ((("startTime" AT TIME ZONE 'Europe/Berlin') - interval '7 hours 30 minutes')::date) AS "reminderDay"
    FROM "Event"
) AS "EventReminderDay"
WHERE ("reminderDay" + time '07:30') AT TIME ZONE 'Europe/Berlin' < now() - interval '15 minutes'
ON CONFLICT DO NOTHING;

-- SINcome payout reminder: at 07:30 of the last day of the payout phase.
-- `payoutEndsAt` holds a calendar day at midnight UTC. The old job sent it in
-- the first run after 07:30 (up to 15 minutes after it).
INSERT INTO "SentReminder" ("id", "reminderKey", "occurrenceKey", "profitDistributionCycleId")
SELECT replace(gen_random_uuid()::text, '-', ''), 'sincome_payout', to_char("payoutEndsAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD'), "id"
FROM "ProfitDistributionCycle"
WHERE "payoutEndsAt" IS NOT NULL
    AND ((("payoutEndsAt" AT TIME ZONE 'UTC')::date) + time '07:30') AT TIME ZONE 'Europe/Berlin' < now() - interval '15 minutes'
ON CONFLICT DO NOTHING;

-- Fleet update reminder: the occurrence is the last change of the citizen to
-- their ships (or the first login). Only a reminder that a citizen got after
-- this change counts as sent (its on-site notification): a citizen without
-- one gets the reminder at the next visit.
INSERT INTO "SentReminder" ("id", "reminderKey", "occurrenceKey", "citizenId")
SELECT replace(gen_random_uuid()::text, '-', ''), 'fleet_update', to_char("lastFleetChange" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), "id"
FROM (
    SELECT "Citizen"."id", GREATEST("Citizen"."welcomedAt", MAX("Ship"."createdAt"), MAX("Ship"."updatedAt")) AS "lastFleetChange"
    FROM "Citizen"
    LEFT JOIN "Ship" ON "Ship"."ownerId" = "Citizen"."id"
    GROUP BY "Citizen"."id"
) AS "CitizenFleetChange"
WHERE "lastFleetChange" IS NOT NULL
    AND EXISTS (
        SELECT 1
        FROM "OnSiteNotification"
        WHERE "OnSiteNotification"."citizenId" = "CitizenFleetChange"."id"
            AND "OnSiteNotification"."notificationType" = 'fleet_update_reminder'
            AND "OnSiteNotification"."createdAt" >= "CitizenFleetChange"."lastFleetChange"
    )
ON CONFLICT DO NOTHING;
