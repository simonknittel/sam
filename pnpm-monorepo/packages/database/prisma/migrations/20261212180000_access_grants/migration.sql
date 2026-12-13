-- CreateEnum
CREATE TYPE "AccessGrantLevel" AS ENUM ('view', 'edit', 'manage');

-- CreateEnum
CREATE TYPE "AccessGrantGranteeKind" AS ENUM ('citizen', 'role', 'everyone', 'event_viewers', 'event_participants', 'event_managers', 'position');

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "ownerId" TEXT;

-- AlterTable
ALTER TABLE "EventTemplate" ADD COLUMN     "ownerId" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "ownerId" TEXT;

-- CreateTable
CREATE TABLE "AccessGrant" (
    "id" TEXT NOT NULL,
    "eventTemplateId" TEXT,
    "wikiPageId" TEXT,
    "eventId" TEXT,
    "taskId" TEXT,
    "granteeKind" "AccessGrantGranteeKind" NOT NULL,
    "granteeCitizenId" TEXT,
    "granteeRoleId" TEXT,
    "granteePositionId" TEXT,
    "level" "AccessGrantLevel" NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "AccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccessGrant_granteeCitizenId_idx" ON "AccessGrant"("granteeCitizenId");

-- CreateIndex
CREATE INDEX "AccessGrant_granteeRoleId_idx" ON "AccessGrant"("granteeRoleId");

-- CreateIndex
CREATE INDEX "AccessGrant_granteePositionId_idx" ON "AccessGrant"("granteePositionId");

-- CreateIndex
CREATE INDEX "Event_ownerId_idx" ON "Event"("ownerId");

-- CreateIndex
CREATE INDEX "EventTemplate_ownerId_idx" ON "EventTemplate"("ownerId");

-- CreateIndex
CREATE INDEX "Task_ownerId_idx" ON "Task"("ownerId");

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_eventTemplateId_fkey" FOREIGN KEY ("eventTemplateId") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_wikiPageId_fkey" FOREIGN KEY ("wikiPageId") REFERENCES "WikiPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_granteeCitizenId_fkey" FOREIGN KEY ("granteeCitizenId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_granteeRoleId_fkey" FOREIGN KEY ("granteeRoleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_granteePositionId_fkey" FOREIGN KEY ("granteePositionId") REFERENCES "EventPosition"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventTemplate" ADD CONSTRAINT "EventTemplate_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Each grant belongs to exactly one item. A new item kind adds its column to
-- this list in its own migration.
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_item_check" CHECK (
  num_nonnulls("eventTemplateId", "wikiPageId", "eventId", "taskId") = 1
);

-- Only the grantee column of the grantee kind is set. A grant to a citizen or
-- to a role cannot lose its grantee and give access to somebody else: the
-- deletion of the citizen or of the role deletes the grant (ON DELETE
-- CASCADE). A position grant can have no position: the deletion of the
-- position sets NULL (ON DELETE SET NULL), and the grant then names nobody.
-- The save validation of the application refuses a new position grant
-- without a position.
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_grantee_check" CHECK (
  ("granteeKind" = 'citizen') = ("granteeCitizenId" IS NOT NULL)
  AND ("granteeKind" = 'role') = ("granteeRoleId" IS NOT NULL)
  AND ("granteeKind" = 'position' OR "granteePositionId" IS NULL)
);

-- The event groups and the positions are relative to an event: they are
-- grantees only of an event and of a wiki page. A CHECK cannot read the
-- namespace of the page, thus the application makes sure that the page is a
-- page of a briefing (namespace EVENT).
ALTER TABLE "AccessGrant" ADD CONSTRAINT "AccessGrant_event_grantee_check" CHECK (
  "granteeKind" NOT IN ('event_viewers', 'event_participants', 'event_managers', 'position')
  OR "eventId" IS NOT NULL
  OR "wikiPageId" IS NOT NULL
);

-- One grant for each grantee of an item, one index for each item column. The
-- grantee is the kind and the id of the citizen, role or position; the groups
-- have an empty text in place of the id. A position grant without a position
-- has NULL, and NULLs are distinct: the deletion of a lineup subtree can set
-- NULL in several grants of one page. Prisma does not know expression
-- indexes, thus they are only here.
--
-- An event has one grant for each grantee and level: the View grants are its
-- visibility and the Manage grants its managers, two separate fields. Thus a
-- role can have both, and the removal of a manager keeps its View grant.
CREATE UNIQUE INDEX "AccessGrant_eventTemplateId_grantee_key" ON "AccessGrant" (
  "eventTemplateId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END)
) WHERE "eventTemplateId" IS NOT NULL;

CREATE UNIQUE INDEX "AccessGrant_wikiPageId_grantee_key" ON "AccessGrant" (
  "wikiPageId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END)
) WHERE "wikiPageId" IS NOT NULL;

CREATE UNIQUE INDEX "AccessGrant_eventId_grantee_key" ON "AccessGrant" (
  "eventId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END),
  "level"
) WHERE "eventId" IS NOT NULL;

CREATE UNIQUE INDEX "AccessGrant_taskId_grantee_key" ON "AccessGrant" (
  "taskId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END)
) WHERE "taskId" IS NOT NULL;
