-- The dashboards of the app "Game MFD", and their column in the access
-- grants. The migration only adds: the previous release does not read the
-- table and the column.
--
-- Each statement can run again: a second run after a failure changes nothing
-- that the first run wrote (see docs/development/changing-database-schema.md).

-- CreateTable
CREATE TABLE IF NOT EXISTS "GameMfdDashboard" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "accentColor" TEXT NOT NULL,
    "spacing" TEXT NOT NULL,
    "document" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedById" TEXT,
    "deletedAt" TIMESTAMPTZ(3),
    "deletedById" TEXT,

    CONSTRAINT "GameMfdDashboard_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "GameMfdDashboard_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GameMfdDashboard_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GameMfdDashboard_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- AlterTable: the column with its foreign key
ALTER TABLE "AccessGrant" ADD COLUMN IF NOT EXISTS "gameMfdDashboardId" TEXT
    CONSTRAINT "AccessGrant_gameMfdDashboardId_fkey" REFERENCES "GameMfdDashboard"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each grant belongs to exactly one item
ALTER TABLE "AccessGrant"
    DROP CONSTRAINT IF EXISTS "AccessGrant_item_check",
    ADD CONSTRAINT "AccessGrant_item_check" CHECK (
        num_nonnulls("eventTemplateId", "wikiPageId", "eventId", "taskId", "flowId", "gameMfdDashboardId") = 1
    );

-- CreateIndex: at most one owner grant for each dashboard
CREATE UNIQUE INDEX IF NOT EXISTS "AccessGrant_gameMfdDashboardId_owner_key" ON "AccessGrant"("gameMfdDashboardId") WHERE ("gameMfdDashboardId" IS NOT NULL AND "level" = 'owner');

-- One grant for each grantee of a dashboard, like the indexes
-- AccessGrant_<item column>_grantee_key of the migration access_grants. It
-- also serves the lookups by dashboard and the cascade delete of a dashboard.
CREATE UNIQUE INDEX IF NOT EXISTS "AccessGrant_gameMfdDashboardId_grantee_key" ON "AccessGrant" (
  "gameMfdDashboardId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END)
) WHERE "gameMfdDashboardId" IS NOT NULL;
