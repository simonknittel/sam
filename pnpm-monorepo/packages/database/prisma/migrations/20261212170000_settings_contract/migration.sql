-- The contract of the migration 20261212163000_settings: it drops the old
-- storages of the settings and "Citizen"."inboxAutoOpenDisabledAt". A release
-- before the code of this migration names that column in each query of
-- "Citizen" without a select, thus such a query fails from this migration
-- on. The code of this migration does not use the old storages, thus it can
-- also run before this migration.
--
-- The release before the Setting table wrote to the old storages until the
-- new release went live. The migration copies the changes of that time: the
-- writes and the removals after the cutoff, which is the start of the
-- migration 20261212163000_settings minus 5 minutes. The margin includes a
-- write that the old release committed after that copy, with an older time.
--
-- The migration runs once. A failed statement does not undo the statements
-- before it (see docs/development/changing-database-schema.md). The
-- statements before the DROP statements can run again: after a failure among
-- them, mark the migration as rolled back (`prisma migrate resolve
-- --rolled-back 20261212170000_settings_contract`) and apply it again. After
-- a failure among the DROP statements, drop the rest by hand and mark the
-- migration as applied.

-- The cutoff. The shadow database of `prisma migrate dev` has no table
-- "_prisma_migrations": there the table stays empty, and the statements below
-- copy and remove nothing.
CREATE TEMPORARY TABLE "settings_copy_cutoff" ("cutoff" TIMESTAMPTZ(3));

DO $$
BEGIN
  IF to_regclass('"_prisma_migrations"') IS NOT NULL THEN
    INSERT INTO "settings_copy_cutoff" ("cutoff")
    SELECT min("started_at") - INTERVAL '5 minutes'
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261212163000_settings';
  END IF;
END $$;

-- The rows of the old storages with the key, the owner and the value of
-- "Setting", as the migration 20261212163000_settings copied them. "isDefault"
-- marks a value that is the default of its key.
CREATE TEMPORARY TABLE "old_setting" AS
SELECT 'notifications.web_push.' || "notificationType" AS "key", "citizenId", NULL::text AS "oauthGrantId", 'false'::jsonb AS "value", false AS "isDefault", "disabledAt" AS "updatedAt", NULL::text AS "updatedById"
FROM "NotificationSetting"
WHERE "channel"::text = 'WEB_PUSH'
UNION ALL
SELECT 'notifications.inbox_auto_open', "id", NULL, 'false'::jsonb, false, "inboxAutoOpenDisabledAt", NULL
FROM "Citizen"
WHERE "inboxAutoOpenDisabledAt" IS NOT NULL
UNION ALL
SELECT 'calendar.entry_types.' || "entryType", "citizenId", NULL, 'false'::jsonb, false, "disabledAt", NULL
FROM "CalendarEntryTypeSetting"
UNION ALL
SELECT 'seasonal.themes.' || replace("eventKey", '-', '_'), "citizenId", NULL, 'false'::jsonb, false, "disabledAt", NULL
FROM "SeasonalThemeSetting"
UNION ALL
SELECT 'mcp.tools.' || "toolName", NULL, "grantId", 'false'::jsonb, false, "disabledAt", NULL
FROM "McpToolSetting"
UNION ALL
SELECT 'iam.human_resources_role_ids', NULL, NULL, "value", "value" = '[]'::jsonb, "updatedAt", "updatedById"
FROM "IamSetting"
WHERE "key"::text = 'HUMAN_RESOURCES_ROLE_IDS'
UNION ALL
SELECT 'silc.auec_conversion_rate', NULL, NULL, to_jsonb("value"::bigint), "value" = '1', "updatedAt", "updatedById"
FROM "SilcSetting"
WHERE "key"::text = 'AUEC_CONVERSION_RATE' AND "value" ~ '^[1-9][0-9]{0,14}$'
UNION ALL
SELECT
  CASE
    WHEN "key" = 'featuredPages' THEN 'wiki.featured_page_ids'
    WHEN "key" = 'dashboardPage' THEN 'wiki.dashboard_page_id'
    WHEN "key" = 'iframeAllowlist' THEN 'wiki.iframe_allowlist'
    ELSE 'wiki.page_links.' || substring("key" FROM length('pageLink:') + 1)
  END,
  NULL, NULL, "value", "value" IN ('[]'::jsonb, 'null'::jsonb), "updatedAt", "updatedById"
FROM "WikiSetting"
WHERE "key" IN ('featuredPages', 'dashboardPage', 'iframeAllowlist') OR "key" LIKE 'pageLink:%';

-- A late write of a value replaces a row of "Setting" that is older
INSERT INTO "Setting" ("id", "key", "value", "citizenId", "oauthGrantId", "createdAt", "updatedAt", "updatedById")
SELECT replace(gen_random_uuid()::text, '-', ''), "old"."key", "old"."value", "old"."citizenId", "old"."oauthGrantId", "old"."updatedAt", "old"."updatedAt", "old"."updatedById"
FROM "old_setting" AS "old"
JOIN "settings_copy_cutoff" ON "old"."updatedAt" > "settings_copy_cutoff"."cutoff"
WHERE NOT "old"."isDefault"
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO UPDATE
SET "value" = EXCLUDED."value", "updatedAt" = EXCLUDED."updatedAt", "updatedById" = EXCLUDED."updatedById"
WHERE "Setting"."updatedAt" < EXCLUDED."updatedAt";

-- A late write of the default removes a row of "Setting" that is older
DELETE FROM "Setting"
USING "old_setting" AS "old", "settings_copy_cutoff"
WHERE "old"."isDefault"
  AND "old"."updatedAt" > "settings_copy_cutoff"."cutoff"
  AND "Setting"."key" = "old"."key"
  AND "Setting"."citizenId" IS NOT DISTINCT FROM "old"."citizenId"
  AND "Setting"."oauthGrantId" IS NOT DISTINCT FROM "old"."oauthGrantId"
  AND "Setting"."updatedAt" < "old"."updatedAt";

-- A late removal: a row of "Setting" that is not newer than the cutoff is a
-- copy of the migration 20261212163000_settings, because the new release
-- writes only newer rows. Without its old row, the old release removed it
-- after the copy: a switch switched on again, or a wiki page link or the
-- dashboard page removed.
DELETE FROM "Setting"
USING "settings_copy_cutoff"
WHERE "Setting"."updatedAt" <= "settings_copy_cutoff"."cutoff"
  AND NOT EXISTS (
    SELECT 1
    FROM "old_setting" AS "old"
    WHERE "old"."key" = "Setting"."key"
      AND "old"."citizenId" IS NOT DISTINCT FROM "Setting"."citizenId"
      AND "old"."oauthGrantId" IS NOT DISTINCT FROM "Setting"."oauthGrantId"
  );

DROP TABLE "old_setting";

DROP TABLE "settings_copy_cutoff";

-- DropTable
DROP TABLE "NotificationSetting";

-- DropTable
DROP TABLE "CalendarEntryTypeSetting";

-- DropTable
DROP TABLE "SeasonalThemeSetting";

-- DropTable
DROP TABLE "McpToolSetting";

-- DropTable
DROP TABLE "IamSetting";

-- DropTable
DROP TABLE "SilcSetting";

-- DropTable
DROP TABLE "WikiSetting";

-- AlterTable
ALTER TABLE "Citizen" DROP COLUMN "inboxAutoOpenDisabledAt";

-- DropEnum
DROP TYPE "NotificationChannel";

-- DropEnum
DROP TYPE "IamSettingKey";

-- DropEnum
DROP TYPE "SilcSettingKey";
