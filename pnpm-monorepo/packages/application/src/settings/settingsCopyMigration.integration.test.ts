import { prisma } from "@sam-monorepo/database";
import {
  CalendarEntryType,
  NotificationKind,
  SeasonalEventKey,
  SettingFamily,
  SettingKey,
  SettingScope,
  WikiPageLinkKey,
  getSettingFamilyKey,
} from "@sam-monorepo/domain";
import { readFile } from "node:fs/promises";
import { beforeEach, expect, test } from "vitest";
import { truncateAllTables } from "../../test/database.js";
import {
  readSettingFamilyValue,
  readSettingValue,
  readSettingValues,
  selectSwitchedOffSettings,
  toSwitchedOffMembers,
} from "./readSettings.js";

const MIGRATIONS = new URL(
  "../../../database/prisma/migrations/",
  import.meta.url,
);

/** Runs all statements of the file in one query */
const runMigration = async (name: string) => {
  const sql = await readFile(
    new URL(`${name}/migration.sql`, MIGRATIONS),
    "utf8",
  );
  await prisma.$executeRawUnsafe(sql);
};

const runExpandMigration = () => runMigration("20261212163000_settings");

const runContractMigration = () =>
  runMigration("20261212170000_settings_contract");

/**
 * The contract migration drops the old storages, thus each test makes them
 * again, with the columns that the migrations read
 */
const MAKE_OLD_STORAGES = `
  DROP TABLE IF EXISTS "NotificationSetting", "CalendarEntryTypeSetting", "SeasonalThemeSetting", "McpToolSetting", "IamSetting", "SilcSetting", "WikiSetting";
  DROP TYPE IF EXISTS "NotificationChannel", "IamSettingKey", "SilcSettingKey";
  ALTER TABLE "Citizen" DROP COLUMN IF EXISTS "inboxAutoOpenDisabledAt";
  CREATE TYPE "NotificationChannel" AS ENUM ('WEB_PUSH');
  CREATE TYPE "IamSettingKey" AS ENUM ('HUMAN_RESOURCES_ROLE_IDS');
  CREATE TYPE "SilcSettingKey" AS ENUM ('AUEC_CONVERSION_RATE');
  CREATE TABLE "NotificationSetting" ("id" TEXT PRIMARY KEY, "citizenId" TEXT NOT NULL, "notificationType" TEXT NOT NULL, "channel" "NotificationChannel" NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL);
  CREATE TABLE "CalendarEntryTypeSetting" ("id" TEXT PRIMARY KEY, "citizenId" TEXT NOT NULL, "entryType" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL);
  CREATE TABLE "SeasonalThemeSetting" ("id" TEXT PRIMARY KEY, "citizenId" TEXT NOT NULL, "eventKey" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL);
  CREATE TABLE "McpToolSetting" ("id" TEXT PRIMARY KEY, "grantId" TEXT NOT NULL, "toolName" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL);
  CREATE TABLE "IamSetting" ("key" "IamSettingKey" PRIMARY KEY, "value" JSONB NOT NULL, "updatedAt" TIMESTAMPTZ(3) NOT NULL, "updatedById" TEXT);
  CREATE TABLE "SilcSetting" ("key" "SilcSettingKey" PRIMARY KEY, "value" TEXT NOT NULL, "updatedAt" TIMESTAMPTZ(3), "updatedById" TEXT);
  CREATE TABLE "WikiSetting" ("key" TEXT PRIMARY KEY, "value" JSONB NOT NULL, "updatedAt" TIMESTAMPTZ(3) NOT NULL, "updatedById" TEXT);
  ALTER TABLE "Citizen" ADD COLUMN "inboxAutoOpenDisabledAt" TIMESTAMPTZ(3);
`;

/**
 * Before the cutoff of the contract migration: the start of the expand
 * migration in "_prisma_migrations" minus 5 minutes
 */
const BEFORE_CUTOFF = "'2000-01-01T00:00:00.000Z'";

/** After the cutoff: the setup of the test database ran the expand migration */
const AFTER_CUTOFF = "CURRENT_TIMESTAMP - INTERVAL '1 minute'";

beforeEach(async () => {
  await truncateAllTables();
  await prisma.$executeRawUnsafe(MAKE_OLD_STORAGES);
});

test("the copied rows give the values of the old storages", async () => {
  const [citizen, otherCitizen] = await Promise.all([
    prisma.citizen.create({ data: { handle: "citizen" } }),
    prisma.citizen.create({ data: { handle: "other" } }),
  ]);
  const user = await prisma.user.create({ data: {} });
  const grant = await prisma.oAuthGrant.create({
    data: {
      userId: user.id,
      clientId: "https://client.example.com/metadata",
      clientName: "Client",
      redirectHost: "client.example.com",
      scope: "mcp",
      resource: "https://sam.example.com/api/mcp",
    },
  });
  const role = await prisma.role.create({ data: { name: "Human Resources" } });
  const [page, otherPage] = await Promise.all([
    prisma.wikiPage.create({ data: { title: "Page", slug: "page" } }),
    prisma.wikiPage.create({ data: { title: "Other", slug: "other" } }),
  ]);

  // String literals also fit the enum columns
  const disabledAt = BEFORE_CUTOFF;
  for (const statement of [
    `INSERT INTO "NotificationSetting" ("id", "citizenId", "notificationType", "channel", "disabledAt") VALUES ('notification', '${citizen.id}', '${NotificationKind.EventCreated}', 'WEB_PUSH', ${disabledAt})`,
    `INSERT INTO "CalendarEntryTypeSetting" ("id", "citizenId", "entryType", "disabledAt") VALUES ('calendar', '${citizen.id}', '${CalendarEntryType.Birthday}', ${disabledAt})`,
    `INSERT INTO "SeasonalThemeSetting" ("id", "citizenId", "eventKey", "disabledAt") VALUES ('seasonal', '${citizen.id}', '${SeasonalEventKey.NewYear}', ${disabledAt})`,
    `INSERT INTO "McpToolSetting" ("id", "grantId", "toolName", "disabledAt") VALUES ('tool', '${grant.id}', 'delete_ship', ${disabledAt})`,
    `UPDATE "Citizen" SET "inboxAutoOpenDisabledAt" = ${disabledAt} WHERE "id" = '${citizen.id}'`,
    `INSERT INTO "IamSetting" ("key", "value", "updatedAt") VALUES ('HUMAN_RESOURCES_ROLE_IDS', '["${role.id}"]', ${disabledAt})`,
    `INSERT INTO "SilcSetting" ("key", "value", "updatedAt") VALUES ('AUEC_CONVERSION_RATE', '250', NULL)`,
    `INSERT INTO "WikiSetting" ("key", "value", "updatedAt") VALUES ('featuredPages', '["${otherPage.id}", "${page.id}"]', ${disabledAt}), ('dashboardPage', '"${page.id}"', ${disabledAt}), ('iframeAllowlist', '["example.com"]', ${disabledAt}), ('pageLink:support', '"${otherPage.id}"', ${disabledAt})`,
  ])
    await prisma.$executeRawUnsafe(statement);

  await runExpandMigration();
  // It changes nothing: the old rows are older than its cutoff
  await runContractMigration();

  const citizenKeys = [
    getSettingFamilyKey(
      SettingFamily.WebPushNotification,
      NotificationKind.EventCreated,
    ),
    getSettingFamilyKey(
      SettingFamily.WebPushNotification,
      NotificationKind.EventUpdated,
    ),
    getSettingFamilyKey(
      SettingFamily.CalendarEntryType,
      CalendarEntryType.Birthday,
    ),
    getSettingFamilyKey(
      SettingFamily.CalendarEntryType,
      CalendarEntryType.Event,
    ),
    getSettingFamilyKey(SettingFamily.SeasonalTheme, SeasonalEventKey.NewYear),
    getSettingFamilyKey(
      SettingFamily.SeasonalTheme,
      SeasonalEventKey.Christmas,
    ),
    SettingKey.InboxAutoOpen,
  ];
  expect([
    ...(
      await readSettingValues(
        prisma,
        { scope: SettingScope.Citizen, citizenId: citizen.id },
        citizenKeys,
      )
    ).values(),
  ]).toEqual([false, true, false, true, false, true, false]);
  expect(
    await readSettingValue(prisma, SettingKey.InboxAutoOpen, {
      scope: SettingScope.Citizen,
      citizenId: otherCitizen.id,
    }),
  ).toBe(true);

  const toolKeys = ["delete_ship", "list_events"].map((toolName) =>
    getSettingFamilyKey(SettingFamily.McpTool, toolName),
  );
  expect([
    ...(
      await readSettingValues(
        prisma,
        {
          scope: SettingScope.OAuthGrant,
          oauthGrantId: grant.id,
          oauthClientId: grant.clientId,
        },
        toolKeys,
      )
    ).values(),
  ]).toEqual([false, true]);

  const { settings: switchedOffRows } = await prisma.citizen.findUniqueOrThrow({
    where: { id: citizen.id },
    select: {
      settings: selectSwitchedOffSettings(SettingFamily.SeasonalTheme),
    },
  });
  expect(
    toSwitchedOffMembers(SettingFamily.SeasonalTheme, switchedOffRows),
  ).toEqual([SeasonalEventKey.NewYear]);

  expect(
    await readSettingValue(prisma, SettingKey.HumanResourcesRoleIds),
  ).toEqual([role.id]);
  expect(await readSettingValue(prisma, SettingKey.AuecConversionRate)).toBe(
    250,
  );
  expect(
    await readSettingValue(prisma, SettingKey.WikiFeaturedPageIds),
  ).toEqual([otherPage.id, page.id]);
  expect(await readSettingValue(prisma, SettingKey.WikiDashboardPageId)).toBe(
    page.id,
  );
  expect(
    await readSettingValue(prisma, SettingKey.WikiIframeAllowlist),
  ).toEqual(["example.com"]);
  expect(
    (
      await readSettingValues(prisma, { scope: SettingScope.Admin }, [
        getSettingFamilyKey(
          SettingFamily.WikiPageLink,
          WikiPageLinkKey.Support,
        ),
      ])
    ).get("wiki.page_links.support"),
  ).toBe(otherPage.id);

  expect(
    await prisma.$queryRaw`
      SELECT
        to_regclass('"NotificationSetting"') IS NULL AS "tableDropped",
        NOT EXISTS (
          SELECT 1 FROM information_schema.columns
          WHERE table_name = 'Citizen' AND column_name = 'inboxAutoOpenDisabledAt'
        ) AS "columnDropped"
    `,
  ).toEqual([{ tableDropped: true, columnDropped: true }]);
});

test("the copy leaves out the old rows with the default", async () => {
  const disabledAt = BEFORE_CUTOFF;
  for (const statement of [
    `INSERT INTO "IamSetting" ("key", "value", "updatedAt") VALUES ('HUMAN_RESOURCES_ROLE_IDS', '[]', ${disabledAt})`,
    `INSERT INTO "SilcSetting" ("key", "value", "updatedAt") VALUES ('AUEC_CONVERSION_RATE', '1', ${disabledAt})`,
    `INSERT INTO "WikiSetting" ("key", "value", "updatedAt") VALUES ('featuredPages', '[]', ${disabledAt}), ('iframeAllowlist', '[]', ${disabledAt}), ('dashboardPage', 'null', ${disabledAt})`,
  ])
    await prisma.$executeRawUnsafe(statement);

  await runExpandMigration();

  expect(await prisma.setting.count()).toBe(0);
});

test("the contract migration copies the writes of the old release after the cutoff", async () => {
  const citizen = await prisma.citizen.create({ data: { handle: "citizen" } });
  const [role, otherRole] = await Promise.all([
    prisma.role.create({ data: { name: "Role" } }),
    prisma.role.create({ data: { name: "Other role" } }),
  ]);
  const page = await prisma.wikiPage.create({
    data: { title: "Page", slug: "page" },
  });

  await prisma.$executeRawUnsafe(
    `INSERT INTO "WikiSetting" ("key", "value", "updatedAt") VALUES ('iframeAllowlist', '["example.com"]', ${BEFORE_CUTOFF})`,
  );
  await runExpandMigration();

  for (const statement of [
    // The new release
    `INSERT INTO "Setting" ("id", "key", "value", "createdAt", "updatedAt") VALUES ('hr', '${SettingKey.HumanResourcesRoleIds}', '["${role.id}"]', CURRENT_TIMESTAMP - INTERVAL '2 minutes', CURRENT_TIMESTAMP - INTERVAL '2 minutes'), ('rate', '${SettingKey.AuecConversionRate}', '300', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
    // The old release, before and after the writes of the new release
    `INSERT INTO "IamSetting" ("key", "value", "updatedAt") VALUES ('HUMAN_RESOURCES_ROLE_IDS', '["${otherRole.id}"]', ${AFTER_CUTOFF})`,
    `INSERT INTO "SilcSetting" ("key", "value", "updatedAt") VALUES ('AUEC_CONVERSION_RATE', '400', CURRENT_TIMESTAMP - INTERVAL '3 minutes')`,
    `INSERT INTO "WikiSetting" ("key", "value", "updatedAt") VALUES ('featuredPages', '["${page.id}"]', ${AFTER_CUTOFF})`,
    `UPDATE "WikiSetting" SET "value" = '[]', "updatedAt" = ${AFTER_CUTOFF} WHERE "key" = 'iframeAllowlist'`,
    `INSERT INTO "NotificationSetting" ("id", "citizenId", "notificationType", "channel", "disabledAt") VALUES ('notification', '${citizen.id}', '${NotificationKind.EventCreated}', 'WEB_PUSH', ${AFTER_CUTOFF})`,
    `UPDATE "Citizen" SET "inboxAutoOpenDisabledAt" = ${AFTER_CUTOFF} WHERE "id" = '${citizen.id}'`,
  ])
    await prisma.$executeRawUnsafe(statement);

  await runContractMigration();

  // An old value wins only over an older row
  expect(
    await readSettingValue(prisma, SettingKey.HumanResourcesRoleIds),
  ).toEqual([otherRole.id]);
  expect(await readSettingValue(prisma, SettingKey.AuecConversionRate)).toBe(
    300,
  );
  expect(
    await readSettingValue(prisma, SettingKey.WikiFeaturedPageIds),
  ).toEqual([page.id]);
  // A late write of the default removes the row
  expect(
    await prisma.setting.count({
      where: { key: SettingKey.WikiIframeAllowlist },
    }),
  ).toBe(0);
  expect([
    ...(
      await readSettingValues(
        prisma,
        { scope: SettingScope.Citizen, citizenId: citizen.id },
        [
          getSettingFamilyKey(
            SettingFamily.WebPushNotification,
            NotificationKind.EventCreated,
          ),
          SettingKey.InboxAutoOpen,
        ],
      )
    ).values(),
  ]).toEqual([false, false]);
});

test("the contract migration carries the removals of the old release after the cutoff", async () => {
  const citizen = await prisma.citizen.create({ data: { handle: "citizen" } });
  const user = await prisma.user.create({ data: {} });
  const grant = await prisma.oAuthGrant.create({
    data: {
      userId: user.id,
      clientId: "https://client.example.com/metadata",
      clientName: "Client",
      redirectHost: "client.example.com",
      scope: "mcp",
      resource: "https://sam.example.com/api/mcp",
    },
  });
  const page = await prisma.wikiPage.create({
    data: { title: "Page", slug: "page" },
  });

  for (const statement of [
    `INSERT INTO "SeasonalThemeSetting" ("id", "citizenId", "eventKey", "disabledAt") VALUES ('seasonal', '${citizen.id}', '${SeasonalEventKey.NewYear}', ${BEFORE_CUTOFF})`,
    `INSERT INTO "CalendarEntryTypeSetting" ("id", "citizenId", "entryType", "disabledAt") VALUES ('calendar', '${citizen.id}', '${CalendarEntryType.Birthday}', ${BEFORE_CUTOFF})`,
    `INSERT INTO "McpToolSetting" ("id", "grantId", "toolName", "disabledAt") VALUES ('tool', '${grant.id}', 'delete_ship', ${BEFORE_CUTOFF})`,
    `INSERT INTO "WikiSetting" ("key", "value", "updatedAt") VALUES ('dashboardPage', '"${page.id}"', ${BEFORE_CUTOFF})`,
  ])
    await prisma.$executeRawUnsafe(statement);
  await runExpandMigration();

  for (const statement of [
    // The old release switches on again and removes the dashboard page
    `DELETE FROM "SeasonalThemeSetting"`,
    `DELETE FROM "McpToolSetting"`,
    `DELETE FROM "WikiSetting"`,
    // The new release switches off
    `INSERT INTO "Setting" ("id", "key", "value", "citizenId", "createdAt", "updatedAt") VALUES ('christmas', '${getSettingFamilyKey(SettingFamily.SeasonalTheme, SeasonalEventKey.Christmas)}', 'false', '${citizen.id}', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
  ])
    await prisma.$executeRawUnsafe(statement);

  await runContractMigration();

  const { settings: switchedOffRows } = await prisma.citizen.findUniqueOrThrow({
    where: { id: citizen.id },
    select: {
      settings: selectSwitchedOffSettings(SettingFamily.SeasonalTheme),
    },
  });
  expect(
    toSwitchedOffMembers(SettingFamily.SeasonalTheme, switchedOffRows),
  ).toEqual([SeasonalEventKey.Christmas]);
  expect(
    await readSettingFamilyValue(
      prisma,
      SettingFamily.CalendarEntryType,
      CalendarEntryType.Birthday,
      { scope: SettingScope.Citizen, citizenId: citizen.id },
    ),
  ).toBe(false);
  expect(
    await readSettingFamilyValue(prisma, SettingFamily.McpTool, "delete_ship", {
      scope: SettingScope.OAuthGrant,
      oauthGrantId: grant.id,
      oauthClientId: grant.clientId,
    }),
  ).toBe(true);
  expect(await readSettingValue(prisma, SettingKey.WikiDashboardPageId)).toBe(
    null,
  );
});
