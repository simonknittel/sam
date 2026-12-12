-- One table for the settings of the registry in the domain package. The
-- migration copies the rows of the old storages. It can run again: each
-- statement skips what exists. A second run copies an old row again only when
-- the new table has no row for its key and owner, for example after a citizen
-- switched an option on again.

-- CreateTable
CREATE TABLE IF NOT EXISTS "Setting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "citizenId" TEXT,
    "oauthGrantId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Setting_citizenId_idx" ON "Setting"("citizenId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Setting_oauthGrantId_idx" ON "Setting"("oauthGrantId");

-- One row for each key and owner. NULLS NOT DISTINCT: an admin setting has
-- no owner, and it exists only once. Prisma cannot express it.
CREATE UNIQUE INDEX IF NOT EXISTS "Setting_key_citizenId_oauthGrantId_key" ON "Setting"("key", "citizenId", "oauthGrantId") NULLS NOT DISTINCT;

-- At most one owner column
ALTER TABLE "Setting" DROP CONSTRAINT IF EXISTS "Setting_owner_check";
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_owner_check" CHECK (num_nonnulls("citizenId", "oauthGrantId") <= 1);

-- AddForeignKey
ALTER TABLE "Setting" DROP CONSTRAINT IF EXISTS "Setting_citizenId_fkey";
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Setting" DROP CONSTRAINT IF EXISTS "Setting_oauthGrantId_fkey";
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_oauthGrantId_fkey" FOREIGN KEY ("oauthGrantId") REFERENCES "OAuthGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Setting" DROP CONSTRAINT IF EXISTS "Setting_updatedById_fkey";
ALTER TABLE "Setting" ADD CONSTRAINT "Setting_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The ids have the pattern of the ids of the Prisma client (lowercase letters
-- and digits, at most 32 characters). The copy leaves out the old rows with
-- the default of their key: a row holds only a value that is not the default
-- (see `defaultValue` in the registry). An old switch row is always a
-- switched-off switch.

-- Web push notifications: the notification type is the last segment
INSERT INTO "Setting" ("id", "key", "value", "citizenId", "createdAt", "updatedAt")
SELECT replace(gen_random_uuid()::text, '-', ''), 'notifications.web_push.' || "notificationType", 'false'::jsonb, "citizenId", "disabledAt", "disabledAt"
FROM "NotificationSetting"
WHERE "channel"::text = 'WEB_PUSH'
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The automatic opening of the inbox
INSERT INTO "Setting" ("id", "key", "value", "citizenId", "createdAt", "updatedAt")
SELECT replace(gen_random_uuid()::text, '-', ''), 'notifications.inbox_auto_open', 'false'::jsonb, "id", "inboxAutoOpenDisabledAt", "inboxAutoOpenDisabledAt"
FROM "Citizen"
WHERE "inboxAutoOpenDisabledAt" IS NOT NULL
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The entry types of the calendar
INSERT INTO "Setting" ("id", "key", "value", "citizenId", "createdAt", "updatedAt")
SELECT replace(gen_random_uuid()::text, '-', ''), 'calendar.entry_types.' || "entryType", 'false'::jsonb, "citizenId", "disabledAt", "disabledAt"
FROM "CalendarEntryTypeSetting"
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The seasonal themes: a key segment has an underscore instead of a dash
INSERT INTO "Setting" ("id", "key", "value", "citizenId", "createdAt", "updatedAt")
SELECT replace(gen_random_uuid()::text, '-', ''), 'seasonal.themes.' || replace("eventKey", '-', '_'), 'false'::jsonb, "citizenId", "disabledAt", "disabledAt"
FROM "SeasonalThemeSetting"
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The MCP tools of a connected AI client
INSERT INTO "Setting" ("id", "key", "value", "oauthGrantId", "createdAt", "updatedAt")
SELECT replace(gen_random_uuid()::text, '-', ''), 'mcp.tools.' || "toolName", 'false'::jsonb, "grantId", "disabledAt", "disabledAt"
FROM "McpToolSetting"
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The roles of Human Resources
INSERT INTO "Setting" ("id", "key", "value", "createdAt", "updatedAt", "updatedById")
SELECT replace(gen_random_uuid()::text, '-', ''), 'iam.human_resources_role_ids', "value", "updatedAt", "updatedAt", "updatedById"
FROM "IamSetting"
WHERE "key"::text = 'HUMAN_RESOURCES_ROLE_IDS' AND "value" <> '[]'::jsonb
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The conversion rate: the old CHECK "SilcSetting_value_check" allows only a
-- positive whole number, the new value is a JSON number. A number above the
-- safe integers of JavaScript (16 digits) stays out: its schema refuses it.
-- The default is 1.
INSERT INTO "Setting" ("id", "key", "value", "createdAt", "updatedAt", "updatedById")
SELECT replace(gen_random_uuid()::text, '-', ''), 'silc.auec_conversion_rate', to_jsonb("value"::bigint), COALESCE("updatedAt", CURRENT_TIMESTAMP), COALESCE("updatedAt", CURRENT_TIMESTAMP), "updatedById"
FROM "SilcSetting"
WHERE "key"::text = 'AUEC_CONVERSION_RATE' AND "value" ~ '^[1-9][0-9]{0,14}$' AND "value" <> '1'
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;

-- The wiki settings. The page links had the key "pageLink:<link>". The default
-- of the lists is [], the default of the pages is null.
INSERT INTO "Setting" ("id", "key", "value", "createdAt", "updatedAt", "updatedById")
SELECT replace(gen_random_uuid()::text, '-', ''),
  CASE
    WHEN "key" = 'featuredPages' THEN 'wiki.featured_page_ids'
    WHEN "key" = 'dashboardPage' THEN 'wiki.dashboard_page_id'
    WHEN "key" = 'iframeAllowlist' THEN 'wiki.iframe_allowlist'
    ELSE 'wiki.page_links.' || substring("key" FROM length('pageLink:') + 1)
  END,
  "value", "updatedAt", "updatedAt", "updatedById"
FROM "WikiSetting"
WHERE ("key" IN ('featuredPages', 'dashboardPage', 'iframeAllowlist') OR "key" LIKE 'pageLink:%')
  AND "value" NOT IN ('[]'::jsonb, 'null'::jsonb)
ON CONFLICT ("key", "citizenId", "oauthGrantId") DO NOTHING;
