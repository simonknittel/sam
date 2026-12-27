-- The external apps with their feature "iframe", and their column in the
-- access grants. The migration only adds: the previous release does not read
-- the tables and the column.
--
-- Each statement can run again: a second run after a failure changes nothing
-- that the first run wrote (see docs/development/changing-database-schema.md).

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExternalApp" (
    "id" TEXT NOT NULL,
    "name" CITEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "icon" TEXT NOT NULL,
    "tags" TEXT[],
    "imageId" TEXT,
    "featuredAt" TIMESTAMPTZ(3),
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "ExternalApp_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ExternalApp_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "Upload"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ExternalApp_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ExternalApp_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ExternalApp_name_key" ON "ExternalApp"("name");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ExternalApp_slug_key" ON "ExternalApp"("slug");

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExternalAppIframe" (
    "id" TEXT NOT NULL,
    "externalAppId" TEXT NOT NULL,
    "allow" TEXT,
    "sandbox" TEXT,
    "tokenAudience" TEXT,
    "tokenPermissionResources" TEXT[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ExternalAppIframe_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ExternalAppIframe_externalAppId_fkey" FOREIGN KEY ("externalAppId") REFERENCES "ExternalApp"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ExternalAppIframe_externalAppId_key" ON "ExternalAppIframe"("externalAppId");

-- CreateTable
CREATE TABLE IF NOT EXISTS "ExternalAppIframePage" (
    "id" TEXT NOT NULL,
    "iframeId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "isInCreateMenu" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExternalAppIframePage_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ExternalAppIframePage_iframeId_fkey" FOREIGN KEY ("iframeId") REFERENCES "ExternalAppIframe"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ExternalAppIframePage_iframeId_slug_key" ON "ExternalAppIframePage"("iframeId", "slug");

-- AlterTable: the column with its foreign key
ALTER TABLE "AccessGrant" ADD COLUMN IF NOT EXISTS "externalAppId" TEXT
    CONSTRAINT "AccessGrant_externalAppId_fkey" REFERENCES "ExternalApp"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each grant belongs to exactly one item
ALTER TABLE "AccessGrant"
    DROP CONSTRAINT IF EXISTS "AccessGrant_item_check",
    ADD CONSTRAINT "AccessGrant_item_check" CHECK (
        num_nonnulls("eventTemplateId", "wikiPageId", "eventId", "taskId", "flowId", "gameMfdDashboardId", "externalAppId") = 1
    );

-- One grant for each grantee of an app, like the indexes
-- AccessGrant_<item column>_grantee_key of the migration access_grants. It
-- also serves the lookups by app and the cascade delete of an app.
CREATE UNIQUE INDEX IF NOT EXISTS "AccessGrant_externalAppId_grantee_key" ON "AccessGrant" (
  "externalAppId",
  "granteeKind",
  (CASE "granteeKind"
    WHEN 'citizen' THEN "granteeCitizenId"
    WHEN 'role' THEN "granteeRoleId"
    WHEN 'position' THEN "granteePositionId"
    ELSE ''
  END)
) WHERE "externalAppId" IS NOT NULL;

-- The apps that were in the code of the web app, with their ids and slugs.
-- The managers upload the images in the web app.
INSERT INTO "ExternalApp" ("id", "name", "slug", "description", "icon", "tags", "featuredAt", "publishedAt", "updatedAt")
VALUES
    (
        'cmfavc1fu0000eo9v2ff6bfh2',
        'SILO-Anfrage',
        'silo-request',
        'Hier kannst du Materialeinträge anmelden, aktuelle Angebote und Preislisten anfordern.',
        'form',
        ARRAY['economics'],
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'mwibr68eokqvhw23c3r7msih',
        'Scrapper''s Codex',
        'scrappers-codex',
        'Verkaufe einfach und schnell deinen Loot gewinnbringend über den Schwarzmarkt der Org',
        'shopping_basket',
        ARRAY['economics'],
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'dicld2d3ciqvi3fs6i5jxw60',
        'Projekte',
        'projects',
        'Verfolge den Fortschritt unserer Org-internen Projekte',
        'progress',
        ARRAY['economics'],
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    ),
    (
        'j9u0oufr7x52vcfn352ec15j',
        'SC Payslip',
        'payslip',
        'Teile den Gewinn deiner Crew fair auf und erfahre, wer wem wie viel aUEC überweisen muss',
        'invoice',
        ARRAY['economics'],
        NULL,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
    )
ON CONFLICT DO NOTHING;

-- The new ids are 25 characters, start with "c" and have only lowercase
-- letters and digits, like the ids of the migration access_grants_backfill.
INSERT INTO "ExternalAppIframe" ("id", "externalAppId", "allow", "tokenPermissionResources", "updatedAt")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "app"."id",
    CASE "app"."id" WHEN 'j9u0oufr7x52vcfn352ec15j' THEN 'clipboard-write' END,
    ARRAY[]::TEXT[],
    CURRENT_TIMESTAMP
FROM "ExternalApp" AS "app"
WHERE "app"."id" IN (
    'cmfavc1fu0000eo9v2ff6bfh2',
    'mwibr68eokqvhw23c3r7msih',
    'dicld2d3ciqvi3fs6i5jxw60',
    'j9u0oufr7x52vcfn352ec15j'
)
ON CONFLICT DO NOTHING;

-- The start page of each app
INSERT INTO "ExternalAppIframePage" ("id", "iframeId", "position", "slug", "title", "url", "isInCreateMenu")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "iframe"."id",
    0,
    '',
    "app"."name",
    "startPage"."url",
    "startPage"."isInCreateMenu"
FROM (
    VALUES
        ('cmfavc1fu0000eo9v2ff6bfh2', 'https://docs.google.com/forms/d/e/1FAIpQLSeHEgpv4GmnZhu7MS2aQc9zgETWQw8tusJ7oaGLsyuHeD1LMw/viewform', TRUE),
        ('mwibr68eokqvhw23c3r7msih', 'https://docs.google.com/spreadsheets/d/1W0vy49cM3f6v-OeDrvxB79fd-EUmAxHttJHqOurezvg', FALSE),
        ('dicld2d3ciqvi3fs6i5jxw60', 'https://script.google.com/macros/s/AKfycbwDnz0ooW3_sTLz-y7zSJsNJMyEbzpm-2BdJnmSNCdr9Rxk8171Z60Xj5ACgqNCnlEjrg/exec', FALSE),
        ('j9u0oufr7x52vcfn352ec15j', 'https://payslip.cheesy.cloud/', FALSE)
) AS "startPage" ("externalAppId", "url", "isInCreateMenu")
INNER JOIN "ExternalApp" AS "app" ON "app"."id" = "startPage"."externalAppId"
INNER JOIN "ExternalAppIframe" AS "iframe" ON "iframe"."externalAppId" = "app"."id"
ON CONFLICT DO NOTHING;

-- Everyone can open the apps
INSERT INTO "AccessGrant" ("id", "externalAppId", "granteeKind", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "app"."id",
    'everyone',
    'view'
FROM "ExternalApp" AS "app"
WHERE "app"."id" IN (
    'cmfavc1fu0000eo9v2ff6bfh2',
    'mwibr68eokqvhw23c3r7msih',
    'dicld2d3ciqvi3fs6i5jxw60',
    'j9u0oufr7x52vcfn352ec15j'
)
ON CONFLICT DO NOTHING;

-- The teams. The handle of a citizen is not unique in the database, and an
-- Edit grant gives rights: a handle with no or with more than one citizen
-- gets no grant. A manager then adds the citizen in the web app.
INSERT INTO "AccessGrant" ("id", "externalAppId", "granteeKind", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "app"."id",
    'citizen',
    "citizen"."id",
    'edit'
FROM (
    VALUES
        ('cmfavc1fu0000eo9v2ff6bfh2', 'Waffelkeks'),
        ('mwibr68eokqvhw23c3r7msih', 'Salbei'),
        ('mwibr68eokqvhw23c3r7msih', 'Waffelkeks'),
        ('dicld2d3ciqvi3fs6i5jxw60', 'GeronBraginson'),
        ('dicld2d3ciqvi3fs6i5jxw60', 'Redilian'),
        ('j9u0oufr7x52vcfn352ec15j', 'Mittelalter_Gouda')
) AS "member" ("externalAppId", "handle")
INNER JOIN "ExternalApp" AS "app" ON "app"."id" = "member"."externalAppId"
INNER JOIN "Citizen" AS "citizen"
    ON lower("citizen"."handle") = lower("member"."handle")
    AND "citizen"."deletedAt" IS NULL
WHERE (
    SELECT count(*)
    FROM "Citizen" AS "namesake"
    WHERE lower("namesake"."handle") = lower("member"."handle")
        AND "namesake"."deletedAt" IS NULL
) = 1
ON CONFLICT DO NOTHING;
