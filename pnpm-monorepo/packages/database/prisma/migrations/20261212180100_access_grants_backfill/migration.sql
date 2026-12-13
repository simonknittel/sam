-- The owners and the access grants from the access shapes of the previous
-- release. The statements follow the mapping functions of
-- packages/domain/src/access/storedAccessMapping.ts, and the test
-- accessGrantsBackfill.integration.test.ts of the application package
-- compares the access before and after for each shape.
--
-- The migration only adds: the previous release runs until the new release
-- is live, and it reads the old columns and tables. The contract migration of
-- the access grants removes them.
--
-- Each statement adds only what is missing, thus a second run after a failure
-- changes nothing that the first run wrote. Do not run it after the release:
-- the new release changes the grants and the briefing settings, and a second
-- run would bring back the access of the old tables.
--
-- The ids are 25 characters, start with "c" and have only lowercase letters
-- and digits, like the ids of the migration task_completions.

-- The owner of an item is its grant of the level owner. The unique indexes
-- AccessGrant_<item column>_owner_key allow one owner grant for each item,
-- thus ON CONFLICT DO NOTHING skips the items that have one.

-- The owner of a template stays its owner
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

-- The own owner of a page of the global wiki stays its owner. A page without
-- an own owner inherits the owner of its parent page. The briefing pages have
-- no owner.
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
-- the Discord creator (see getMigratedEventOwnerId()). The Discord id is
-- unique among the citizens that are not deleted. An event from Discord
-- whose Discord creator has no citizen gets no owner.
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

-- The owner of a task is its creator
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

-- The role rows of a template become role grants: READ View and EDIT Edit
-- (see mapEventTemplateRoleAccessToGrants()). A template has one row for
-- each role.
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
ON CONFLICT DO NOTHING;

-- The role rows of a page of the global wiki become role grants: READ View,
-- EDIT Edit and ADMIN Manage (see mapWikiPageAccessToFields()). An EDIT row
-- counts only while the editability of its page is RESTRICTED. As a grant it
-- would also give View, thus such a row without effect gives no grant. One
-- grant for each role, with the highest level (the order of the enum).
--
-- The visibility PUBLIC stays, and it gives no "everyone" grant here: the
-- resolver reads PUBLIC like an "everyone" View grant, and the previous
-- release can still turn a page from PUBLIC to RESTRICTED. The contract
-- migration of the access grants turns PUBLIC into RESTRICTED with an
-- "everyone" View grant.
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
GROUP BY "access"."pageId", "access"."roleId"
ON CONFLICT DO NOTHING;

-- The scopes of a briefing page become its visibility and editability (see
-- toBriefingPageAccessFields()). The previous release ignores these two
-- columns on the pages of the namespace EVENT.
UPDATE "WikiPage"
SET
    "visibility" = CASE "eventReadScope"
        WHEN 'INHERIT' THEN 'INHERIT'
        ELSE 'RESTRICTED'
    END::"WikiPageVisibility",
    "editability" = CASE "eventEditScope"
        WHEN 'INHERIT' THEN 'INHERIT'
        WHEN 'ALL' THEN 'ALL'
        ELSE 'RESTRICTED'
    END::"WikiPageEditability"
WHERE "namespace" = 'EVENT';

-- The read scope of a briefing page becomes a View grant and the edit scope
-- an Edit grant of the event groups (see mapEventWikiScopesToFields()):
-- PARTICIPANTS the event participants, POSITION the position (NULL for a
-- deleted position), and a read scope ALL the event viewers. MANAGERS and
-- INHERIT give no grant, and an edit scope ALL is the editability ALL. One
-- grant for each grantee, with the highest level. The unique indexes cannot
-- find a position grant without a position (NULLs are distinct), thus NOT
-- EXISTS skips the grants of the first run.
WITH "scopeGrant" AS (
    SELECT
        "page"."id" AS "wikiPageId",
        CASE "page"."eventReadScope"
            WHEN 'PARTICIPANTS' THEN 'event_participants'
            WHEN 'POSITION' THEN 'position'
            WHEN 'ALL' THEN 'event_viewers'
        END AS "granteeKind",
        CASE
            WHEN "page"."eventReadScope" = 'POSITION'
                THEN "page"."eventReadScopePositionId"
        END AS "granteePositionId",
        'view' AS "level"
    FROM "WikiPage" AS "page"
    WHERE "page"."namespace" = 'EVENT'
    UNION ALL
    SELECT
        "page"."id",
        CASE "page"."eventEditScope"
            WHEN 'PARTICIPANTS' THEN 'event_participants'
            WHEN 'POSITION' THEN 'position'
        END,
        CASE
            WHEN "page"."eventEditScope" = 'POSITION'
                THEN "page"."eventEditScopePositionId"
        END,
        'edit'
    FROM "WikiPage" AS "page"
    WHERE "page"."namespace" = 'EVENT'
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
    AND NOT EXISTS (
        SELECT 1
        FROM "AccessGrant" AS "grant"
        WHERE "grant"."wikiPageId" = "scopeGrant"."wikiPageId"
            AND "grant"."granteeKind"::text = "scopeGrant"."granteeKind"
            AND "grant"."granteePositionId" IS NOT DISTINCT FROM "scopeGrant"."granteePositionId"
    )
GROUP BY "scopeGrant"."wikiPageId", "scopeGrant"."granteeKind", "scopeGrant"."granteePositionId";

-- A public event gets an "everyone" View grant (see
-- mapEventVisibilityToGrants())
INSERT INTO "AccessGrant" ("id", "eventId", "granteeKind", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "event"."id",
    'everyone',
    'view'
FROM "Event" AS "event"
WHERE "event"."visibility" = 'PUBLIC'
ON CONFLICT DO NOTHING;

-- Each visibility role of an event becomes a role View grant, also on a
-- public event: there the grant takes effect when the event becomes
-- restricted, as the rows did
INSERT INTO "AccessGrant" ("id", "eventId", "granteeKind", "granteeRoleId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "visibilityRole"."eventId",
    'role',
    "visibilityRole"."roleId",
    'view'
FROM "EventVisibilityRole" AS "visibilityRole"
ON CONFLICT DO NOTHING;

-- Each manager of an event becomes a citizen Manage grant (see
-- mapEventManagersToGrants()). In the relation table, "A" is the citizen and
-- "B" the event.
INSERT INTO "AccessGrant" ("id", "eventId", "granteeKind", "granteeCitizenId", "level")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "manager"."B",
    'citizen',
    "manager"."A",
    'manage'
FROM "_eventManagers" AS "manager"
ON CONFLICT DO NOTHING;

-- The owner manages already, thus the owner keeps no own citizen grant, as
-- after a transfer (see mapEventManagersToGrants()). Else the managers field
-- hides the grant, and the former owner manages again after a transfer. Only
-- an event can have such a grant: there the unique index allows one grant
-- for each level, and the templates, the wiki pages and the tasks get no
-- citizen grants here.
DELETE FROM "AccessGrant" AS "grant"
USING "AccessGrant" AS "ownerGrant"
WHERE "ownerGrant"."eventId" = "grant"."eventId"
    AND "ownerGrant"."level" = 'owner'
    AND "grant"."level" <> 'owner'
    AND "grant"."granteeKind" = 'citizen'
    AND "grant"."granteeCitizenId" = "ownerGrant"."granteeCitizenId";
