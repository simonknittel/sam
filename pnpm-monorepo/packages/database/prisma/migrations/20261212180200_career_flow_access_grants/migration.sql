-- The career flows join the access grants: the role rows of "FlowRoleAccess"
-- become role grants of the levels view and edit. The migration only adds:
-- the previous release reads "FlowRoleAccess" until the new release is live.
-- The contract migration of the access grants removes it.
--
-- Each statement can run again: a second run after a failure changes nothing
-- that the first run wrote (see docs/development/changing-database-schema.md).
--
-- The ids are 25 characters, start with "c" and have only lowercase letters
-- and digits, like the ids of access_grants_backfill.

-- AlterTable: the column with its foreign key
ALTER TABLE "AccessGrant" ADD COLUMN IF NOT EXISTS "flowId" TEXT
    CONSTRAINT "AccessGrant_flowId_fkey" REFERENCES "Flow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each grant belongs to exactly one item
ALTER TABLE "AccessGrant"
    DROP CONSTRAINT IF EXISTS "AccessGrant_item_check",
    ADD CONSTRAINT "AccessGrant_item_check" CHECK (
        num_nonnulls("eventTemplateId", "wikiPageId", "eventId", "taskId", "flowId") = 1
    );

-- One grant for each grantee of a flow, like the indexes
-- AccessGrant_<item column>_grantee_key of the migration access_grants. It
-- also serves the lookups by flow and the cascade delete of a flow. A flow
-- has no owner, thus no owner index.
CREATE UNIQUE INDEX IF NOT EXISTS "AccessGrant_flowId_grantee_key" ON "AccessGrant" (
  "flowId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END)
) WHERE "flowId" IS NOT NULL;

-- The role rows of a flow become role grants: READ View and UPDATE Edit. A
-- flow has one row for each role. The rows of a deleted flow become grants
-- too: a deleted flow gives nobody access, and the restore brings the access
-- back.
INSERT INTO "AccessGrant" ("id", "flowId", "granteeKind", "granteeRoleId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "access"."flowId",
    'role',
    "access"."roleId",
    CASE "access"."type"
        WHEN 'READ' THEN 'view'
        WHEN 'UPDATE' THEN 'edit'
    END::"AccessGrantLevel"
FROM "FlowRoleAccess" AS "access"
ON CONFLICT DO NOTHING;
