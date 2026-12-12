-- The contract of the migrations 20261212180000_access_grants,
-- 20261212180100_access_grants_backfill and
-- 20261212180200_career_flow_access_grants: it drops the old access storage
-- of the event templates, the wiki pages, the briefing pages, the events and
-- the career flows, also the old owner columns "EventTemplate"."ownedById"
-- and "WikiPage"."ownerId".
-- Apply it only when the app, the Lambda functions, the relay service and the
-- collab server run the release with the access grants, thus nothing writes
-- the old storage alone any more. That release names the dropped columns in
-- its queries of "Event", "EventTemplate" and "WikiPage": release the code of
-- this migration immediately after it (see docs/development/releasing.md).
-- The code of this migration cannot run before it: it does not know the wiki
-- visibility PUBLIC, and it does not write the old storage, thus the
-- statements below would give back the grants that it removed.
--
-- The release before the access grants wrote only to the old storage until
-- the new release went live. The first statements carry what it wrote in
-- that time, with the statements of access_grants_backfill and
-- career_flow_access_grants: the events and the career flows without grants
-- (the owner is a grant too), and the templates and the pages without grants
-- other than the owner grant, get the grants of their old storage.
-- Then the owner statements of access_grants_backfill run again for the items
-- without an owner grant, and the owner loses its other citizen grants on the
-- item. The release with the access grants writes the old storage from the
-- grants, thus for the items that it wrote these statements change nothing.
--
-- Known limit: a change that the old release made after the migration
-- access_grants_backfill to the old storage of an item that already had
-- grants is not carried, for example a new role of a template or a page with
-- grants other than the owner grant, a new manager of an existing event, a
-- new role of a career flow with grants, or a new owner of an item with an
-- owner grant.
--
-- In the shadow database of `prisma migrate dev` the tables are empty: the
-- statements before the DROP statements change nothing there.
--
-- The migration runs once. A failed statement does not undo the statements
-- before it (see docs/development/changing-database-schema.md). The
-- statements before the DROP statements can run again: after a failure among
-- them, mark the migration as rolled back (`prisma migrate resolve
-- --rolled-back 20261212190000_access_grants_contract`) and apply it again.
-- After a failure from the change of the type "WikiPageVisibility" on, do the
-- rest by hand and mark the migration as applied.
--
-- The ids are 25 characters, start with "c" and have only lowercase letters
-- and digits, like the ids of access_grants_backfill.

-- A template without grants other than the owner grant: its role rows become
-- role grants, READ View and EDIT Edit. access_grants_backfill gave each
-- template with an owner an owner grant, thus here only the missing other
-- grants mark a template that the previous release wrote.
INSERT INTO "AccessGrant" ("id", "eventTemplateId", "granteeKind", "granteeRoleId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "access"."templateId",
    'role',
    "access"."roleId",
    CASE "access"."type"
        WHEN 'READ' THEN 'view'
        WHEN 'EDIT' THEN 'edit'
    END::"AccessGrantLevel"
FROM "EventTemplateRoleAccess" AS "access"
JOIN "EventTemplate" AS "template" ON "template"."id" = "access"."templateId"
WHERE NOT EXISTS (
    SELECT 1
    FROM "AccessGrant" AS "grant"
    WHERE "grant"."eventTemplateId" = "template"."id"
        AND "grant"."level" <> 'owner'
)
ON CONFLICT DO NOTHING;

-- An event without grants: a public event gets an
-- "everyone" View grant, each visibility role a role View grant and each
-- manager a citizen Manage grant. One statement, thus a second run finds the
-- event either with all its grants or without grants. In the relation table
-- of the managers, "A" is the citizen and "B" the event.
WITH "windowEvent" AS (
    SELECT "event"."id", "event"."visibility"
    FROM "Event" AS "event"
    WHERE NOT EXISTS (
        SELECT 1
        FROM "AccessGrant" AS "grant"
        WHERE "grant"."eventId" = "event"."id"
    )
), "windowGrant" AS (
    SELECT
        "windowEvent"."id" AS "eventId",
        'everyone' AS "granteeKind",
        NULL::text AS "granteeRoleId",
        NULL::text AS "granteeCitizenId",
        'view' AS "level"
    FROM "windowEvent"
    WHERE "windowEvent"."visibility" = 'PUBLIC'
    UNION ALL
    SELECT "visibilityRole"."eventId", 'role', "visibilityRole"."roleId", NULL, 'view'
    FROM "EventVisibilityRole" AS "visibilityRole"
    JOIN "windowEvent" ON "windowEvent"."id" = "visibilityRole"."eventId"
    UNION ALL
    SELECT "manager"."B", 'citizen', NULL, "manager"."A", 'manage'
    FROM "_eventManagers" AS "manager"
    JOIN "windowEvent" ON "windowEvent"."id" = "manager"."B"
)
INSERT INTO "AccessGrant" ("id", "eventId", "granteeKind", "granteeRoleId", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "windowGrant"."eventId",
    "windowGrant"."granteeKind"::"AccessGrantGranteeKind",
    "windowGrant"."granteeRoleId",
    "windowGrant"."granteeCitizenId",
    "windowGrant"."level"::"AccessGrantLevel"
FROM "windowGrant"
ON CONFLICT DO NOTHING;

-- A page of the global wiki without grants other than the owner grant: its
-- role rows become role grants, READ View, EDIT Edit and ADMIN Manage.
-- access_grants_backfill gave each page with an own owner an owner grant,
-- thus here only the missing other grants mark a page that the previous
-- release wrote.
INSERT INTO "AccessGrant" ("id", "wikiPageId", "granteeKind", "granteeRoleId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "access"."pageId",
    'role',
    "access"."roleId",
    MAX(
        CASE "access"."type"
            WHEN 'READ' THEN 'view'
            WHEN 'EDIT' THEN 'edit'
            WHEN 'ADMIN' THEN 'manage'
        END::"AccessGrantLevel"
    )
FROM "WikiPageRoleAccess" AS "access"
JOIN "WikiPage" AS "page" ON "page"."id" = "access"."pageId"
WHERE "page"."namespace" = 'WIKI'
    AND ("access"."type" <> 'EDIT' OR "page"."editability" = 'RESTRICTED')
    AND NOT EXISTS (
        SELECT 1
        FROM "AccessGrant" AS "grant"
        WHERE "grant"."wikiPageId" = "page"."id"
            AND "grant"."level" <> 'owner'
    )
GROUP BY "access"."pageId", "access"."roleId"
ON CONFLICT DO NOTHING;

-- A briefing page without grants: the scopes become the visibility, the
-- editability and the grants of the event groups. One statement, thus a
-- second run finds the page either with its settings and grants or as
-- before.
WITH "windowPage" AS (
    SELECT
        "page"."id",
        "page"."eventReadScope",
        "page"."eventReadScopePositionId",
        "page"."eventEditScope",
        "page"."eventEditScopePositionId"
    FROM "WikiPage" AS "page"
    WHERE "page"."namespace" = 'EVENT'
        AND NOT EXISTS (
            SELECT 1
            FROM "AccessGrant" AS "grant"
            WHERE "grant"."wikiPageId" = "page"."id"
        )
), "settings" AS (
    UPDATE "WikiPage" AS "page"
    SET
        "visibility" = CASE "windowPage"."eventReadScope"
            WHEN 'INHERIT' THEN 'INHERIT'
            ELSE 'RESTRICTED'
        END::"WikiPageVisibility",
        "editability" = CASE "windowPage"."eventEditScope"
            WHEN 'INHERIT' THEN 'INHERIT'
            WHEN 'ALL' THEN 'ALL'
            ELSE 'RESTRICTED'
        END::"WikiPageEditability"
    FROM "windowPage"
    WHERE "page"."id" = "windowPage"."id"
), "scopeGrant" AS (
    SELECT
        "windowPage"."id" AS "wikiPageId",
        CASE "windowPage"."eventReadScope"
            WHEN 'PARTICIPANTS' THEN 'event_participants'
            WHEN 'POSITION' THEN 'position'
            WHEN 'ALL' THEN 'event_viewers'
        END AS "granteeKind",
        CASE
            WHEN "windowPage"."eventReadScope" = 'POSITION'
                THEN "windowPage"."eventReadScopePositionId"
        END AS "granteePositionId",
        'view' AS "level"
    FROM "windowPage"
    UNION ALL
    SELECT
        "windowPage"."id",
        CASE "windowPage"."eventEditScope"
            WHEN 'PARTICIPANTS' THEN 'event_participants'
            WHEN 'POSITION' THEN 'position'
        END,
        CASE
            WHEN "windowPage"."eventEditScope" = 'POSITION'
                THEN "windowPage"."eventEditScopePositionId"
        END,
        'edit'
    FROM "windowPage"
)
INSERT INTO "AccessGrant" ("id", "wikiPageId", "granteeKind", "granteePositionId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "scopeGrant"."wikiPageId",
    "scopeGrant"."granteeKind"::"AccessGrantGranteeKind",
    "scopeGrant"."granteePositionId",
    MAX("scopeGrant"."level"::"AccessGrantLevel")
FROM "scopeGrant"
WHERE "scopeGrant"."granteeKind" IS NOT NULL
GROUP BY "scopeGrant"."wikiPageId", "scopeGrant"."granteeKind", "scopeGrant"."granteePositionId";

-- A career flow without grants: its role rows become role grants, READ View
-- and UPDATE Edit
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
WHERE NOT EXISTS (
    SELECT 1
    FROM "AccessGrant" AS "grant"
    WHERE "grant"."flowId" = "access"."flowId"
)
ON CONFLICT DO NOTHING;

-- The owner statements of access_grants_backfill, for the items without an
-- owner grant. They can give an item back to its creator only when the
-- citizen row of a transferred owner was hard-deleted (the deletion of the
-- citizen deletes its owner grant); the app only soft-deletes citizens.
--
-- The owner has no other citizen grant on the item, thus the other citizen
-- grants of the new owner go away. On a template, a wiki page and a task,
-- they go first: the unique index of the grantees would refuse the owner
-- grant. A second run finds the items that the first run gave an owner grant
-- through the unique indexes AccessGrant_<item column>_owner_key.

DELETE FROM "AccessGrant" AS "grant"
USING "EventTemplate" AS "template"
WHERE "grant"."eventTemplateId" = "template"."id"
    AND "grant"."granteeKind" = 'citizen'
    AND "grant"."granteeCitizenId" = "template"."ownedById"
    AND NOT EXISTS (
        SELECT 1
        FROM "AccessGrant" AS "ownerGrant"
        WHERE "ownerGrant"."eventTemplateId" = "template"."id"
            AND "ownerGrant"."level" = 'owner'
    );

INSERT INTO "AccessGrant" ("id", "eventTemplateId", "granteeKind", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "template"."id",
    'citizen',
    "template"."ownedById",
    'owner'
FROM "EventTemplate" AS "template"
WHERE "template"."ownedById" IS NOT NULL
ON CONFLICT DO NOTHING;

DELETE FROM "AccessGrant" AS "grant"
USING "WikiPage" AS "page"
WHERE "grant"."wikiPageId" = "page"."id"
    AND "page"."namespace" = 'WIKI'
    AND "grant"."granteeKind" = 'citizen'
    AND "grant"."granteeCitizenId" = "page"."ownerId"
    AND NOT EXISTS (
        SELECT 1
        FROM "AccessGrant" AS "ownerGrant"
        WHERE "ownerGrant"."wikiPageId" = "page"."id"
            AND "ownerGrant"."level" = 'owner'
    );

INSERT INTO "AccessGrant" ("id", "wikiPageId", "granteeKind", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "page"."id",
    'citizen',
    "page"."ownerId",
    'owner'
FROM "WikiPage" AS "page"
WHERE "page"."namespace" = 'WIKI'
    AND "page"."ownerId" IS NOT NULL
ON CONFLICT DO NOTHING;

-- The owner of an event is its creator, else the citizen whose Discord id is
-- the Discord creator. An event allows one grant for each grantee and level,
-- thus the other citizen grants of the owner go away after the owner grant,
-- as in access_grants_backfill.
INSERT INTO "AccessGrant" ("id", "eventId", "granteeKind", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "eventOwner"."eventId",
    'citizen',
    "eventOwner"."citizenId",
    'owner'
FROM (
    SELECT
        "event"."id" AS "eventId",
        COALESCE(
            "event"."createdById",
            (
                SELECT "citizen"."id"
                FROM "Citizen" AS "citizen"
                WHERE "citizen"."discordId" = "event"."discordCreatorId"
                    AND "citizen"."deletedAt" IS NULL
            )
        ) AS "citizenId"
    FROM "Event" AS "event"
) AS "eventOwner"
WHERE "eventOwner"."citizenId" IS NOT NULL
ON CONFLICT DO NOTHING;

DELETE FROM "AccessGrant" AS "grant"
USING "AccessGrant" AS "ownerGrant"
WHERE "ownerGrant"."eventId" = "grant"."eventId"
    AND "ownerGrant"."level" = 'owner'
    AND "grant"."level" <> 'owner'
    AND "grant"."granteeKind" = 'citizen'
    AND "grant"."granteeCitizenId" = "ownerGrant"."granteeCitizenId";

DELETE FROM "AccessGrant" AS "grant"
USING "Task" AS "task"
WHERE "grant"."taskId" = "task"."id"
    AND "grant"."granteeKind" = 'citizen'
    AND "grant"."granteeCitizenId" = "task"."createdById"
    AND NOT EXISTS (
        SELECT 1
        FROM "AccessGrant" AS "ownerGrant"
        WHERE "ownerGrant"."taskId" = "task"."id"
            AND "ownerGrant"."level" = 'owner'
    );

INSERT INTO "AccessGrant" ("id", "taskId", "granteeKind", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "task"."id",
    'citizen',
    "task"."createdById",
    'owner'
FROM "Task" AS "task"
WHERE "task"."createdById" IS NOT NULL
ON CONFLICT DO NOTHING;

-- A public page becomes RESTRICTED with an "everyone" View grant. Only a
-- top-level page of the global wiki can be PUBLIC (CHECK
-- "WikiPage_public_top_level_check" and the validation of the app).
WITH "publicPage" AS (
    UPDATE "WikiPage"
    SET "visibility" = 'RESTRICTED'
    WHERE "visibility" = 'PUBLIC'
    RETURNING "id"
)
INSERT INTO "AccessGrant" ("id", "wikiPageId", "granteeKind", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "publicPage"."id",
    'everyone',
    'view'
FROM "publicPage"
ON CONFLICT DO NOTHING;

-- The CHECK compares the visibility with PUBLIC, thus the change of the type
-- refuses it
ALTER TABLE "WikiPage" DROP CONSTRAINT "WikiPage_public_top_level_check";

-- AlterEnum
CREATE TYPE "WikiPageVisibility_new" AS ENUM ('INHERIT', 'RESTRICTED');
ALTER TABLE "WikiPage" ALTER COLUMN "visibility" DROP DEFAULT;
ALTER TABLE "WikiPage" ALTER COLUMN "visibility" TYPE "WikiPageVisibility_new" USING ("visibility"::text::"WikiPageVisibility_new");
ALTER TYPE "WikiPageVisibility" RENAME TO "WikiPageVisibility_old";
ALTER TYPE "WikiPageVisibility_new" RENAME TO "WikiPageVisibility";
DROP TYPE "public"."WikiPageVisibility_old";
ALTER TABLE "WikiPage" ALTER COLUMN "visibility" SET DEFAULT 'INHERIT';

-- DropForeignKey
ALTER TABLE "EventTemplate" DROP CONSTRAINT "EventTemplate_ownedById_fkey";

-- DropForeignKey
ALTER TABLE "EventTemplateRoleAccess" DROP CONSTRAINT "EventTemplateRoleAccess_roleId_fkey";

-- DropForeignKey
ALTER TABLE "EventTemplateRoleAccess" DROP CONSTRAINT "EventTemplateRoleAccess_templateId_fkey";

-- DropForeignKey
ALTER TABLE "EventVisibilityRole" DROP CONSTRAINT "EventVisibilityRole_eventId_fkey";

-- DropForeignKey
ALTER TABLE "EventVisibilityRole" DROP CONSTRAINT "EventVisibilityRole_roleId_fkey";

-- DropForeignKey
ALTER TABLE "WikiPage" DROP CONSTRAINT "WikiPage_eventEditScopePositionId_fkey";

-- DropForeignKey
ALTER TABLE "WikiPage" DROP CONSTRAINT "WikiPage_eventReadScopePositionId_fkey";

-- DropForeignKey
ALTER TABLE "WikiPage" DROP CONSTRAINT "WikiPage_ownerId_fkey";

-- DropForeignKey
ALTER TABLE "WikiPageRoleAccess" DROP CONSTRAINT "WikiPageRoleAccess_pageId_fkey";

-- DropForeignKey
ALTER TABLE "WikiPageRoleAccess" DROP CONSTRAINT "WikiPageRoleAccess_roleId_fkey";

-- DropForeignKey
ALTER TABLE "_eventManagers" DROP CONSTRAINT "_eventManagers_A_fkey";

-- DropForeignKey
ALTER TABLE "_eventManagers" DROP CONSTRAINT "_eventManagers_B_fkey";

-- DropForeignKey
ALTER TABLE "FlowRoleAccess" DROP CONSTRAINT "FlowRoleAccess_flowId_fkey";

-- DropForeignKey
ALTER TABLE "FlowRoleAccess" DROP CONSTRAINT "FlowRoleAccess_roleId_fkey";

-- DropIndex
DROP INDEX "EventTemplate_ownedById_idx";

-- AlterTable
ALTER TABLE "Event" DROP COLUMN "visibility";

-- AlterTable
ALTER TABLE "EventTemplate" DROP COLUMN "ownedById";

-- AlterTable
ALTER TABLE "WikiPage" DROP COLUMN "eventEditScope",
DROP COLUMN "eventEditScopePositionId",
DROP COLUMN "eventReadScope",
DROP COLUMN "eventReadScopePositionId",
DROP COLUMN "ownerId";

-- DropTable
DROP TABLE "EventTemplateRoleAccess";

-- DropTable
DROP TABLE "EventVisibilityRole";

-- DropTable
DROP TABLE "WikiPageRoleAccess";

-- DropTable
DROP TABLE "_eventManagers";

-- DropTable
DROP TABLE "FlowRoleAccess";

-- DropEnum
DROP TYPE "EventTemplateAccessType";

-- DropEnum
DROP TYPE "WikiPageAccessType";

-- DropEnum
DROP TYPE "WikiPageEventScope";

-- DropEnum
DROP TYPE "FlowRoleAccessType";
