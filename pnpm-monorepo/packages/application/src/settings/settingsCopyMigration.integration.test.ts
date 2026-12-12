import { prisma } from "@sam-monorepo/database";
import {
  CalendarEntryType,
  NotificationSettingType,
  SeasonalEventKey,
  SettingFamily,
  SettingKey,
  SettingScope,
  WikiPageLinkKey,
  getSettingFamilyKey,
} from "@sam-monorepo/domain";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { TEST_NOW } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  getSwitchedOffSettingsWhere,
  readSettingValue,
  readSettingValues,
  toSwitchedOffMembers,
} from "./readSettings.js";

const EXPAND_MIGRATION = new URL(
  "../../../database/prisma/migrations/20261212163000_settings/migration.sql",
  import.meta.url,
);

const OLD_TABLES = [
  "NotificationSetting",
  "CalendarEntryTypeSetting",
  "SeasonalThemeSetting",
  "McpToolSetting",
  "IamSetting",
  "SilcSetting",
  "WikiSetting",
];

/**
 * The old storages with the columns that the migration reads. The contract
 * migration drops them, thus the test makes them again when they are missing,
 * with text columns instead of the enums.
 */
const MAKE_OLD_STORAGES = [
  `CREATE TABLE IF NOT EXISTS "NotificationSetting" ("id" TEXT PRIMARY KEY, "citizenId" TEXT NOT NULL, "notificationType" TEXT NOT NULL, "channel" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "CalendarEntryTypeSetting" ("id" TEXT PRIMARY KEY, "citizenId" TEXT NOT NULL, "entryType" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "SeasonalThemeSetting" ("id" TEXT PRIMARY KEY, "citizenId" TEXT NOT NULL, "eventKey" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "McpToolSetting" ("id" TEXT PRIMARY KEY, "grantId" TEXT NOT NULL, "toolName" TEXT NOT NULL, "disabledAt" TIMESTAMPTZ(3) NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS "IamSetting" ("key" TEXT PRIMARY KEY, "value" JSONB NOT NULL, "updatedAt" TIMESTAMPTZ(3) NOT NULL, "updatedById" TEXT)`,
  `CREATE TABLE IF NOT EXISTS "SilcSetting" ("key" TEXT PRIMARY KEY, "value" TEXT NOT NULL, "updatedAt" TIMESTAMPTZ(3), "updatedById" TEXT)`,
  `CREATE TABLE IF NOT EXISTS "WikiSetting" ("key" TEXT PRIMARY KEY, "value" JSONB NOT NULL, "updatedAt" TIMESTAMPTZ(3) NOT NULL, "updatedById" TEXT)`,
];

let missingOldTables: string[] = [];
let hadInboxColumn = true;

const runExpandMigration = async () => {
  const sql = await readFile(EXPAND_MIGRATION, "utf8");
  const statements = sql
    .split(/;\s*$/m)
    .map((statement) => statement.trim())
    .filter((statement) =>
      statement.split("\n").some((line) => !line.startsWith("--")),
    );

  for (const statement of statements) await prisma.$executeRawUnsafe(statement);
};

beforeAll(async () => {
  const existingTables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename = ANY(${OLD_TABLES}::text[])
  `;
  const existingTableNames = new Set(
    existingTables.map(({ tablename }) => tablename),
  );
  missingOldTables = OLD_TABLES.filter(
    (table) => !existingTableNames.has(table),
  );

  const inboxColumns = await prisma.$queryRaw<{ exists: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'Citizen' AND column_name = 'inboxAutoOpenDisabledAt'
    ) AS "exists"
  `;
  hadInboxColumn = inboxColumns[0]?.exists ?? false;

  for (const statement of MAKE_OLD_STORAGES)
    await prisma.$executeRawUnsafe(statement);
  await prisma.$executeRawUnsafe(
    `ALTER TABLE "Citizen" ADD COLUMN IF NOT EXISTS "inboxAutoOpenDisabledAt" TIMESTAMPTZ(3)`,
  );
});

afterAll(async () => {
  for (const table of missingOldTables)
    await prisma.$executeRawUnsafe(`DROP TABLE "${table}"`);
  if (!hadInboxColumn)
    await prisma.$executeRawUnsafe(
      `ALTER TABLE "Citizen" DROP COLUMN "inboxAutoOpenDisabledAt"`,
    );
});

beforeEach(async () => {
  await truncateAllTables();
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

  // Fixed test values: string literals also fit the enum columns
  const disabledAt = `'${TEST_NOW.toISOString()}'`;
  for (const statement of [
    `INSERT INTO "NotificationSetting" ("id", "citizenId", "notificationType", "channel", "disabledAt") VALUES ('notification', '${citizen.id}', '${NotificationSettingType.EventCreated}', 'WEB_PUSH', ${disabledAt})`,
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

  const citizenKeys = [
    getSettingFamilyKey(
      SettingFamily.WebPushNotification,
      NotificationSettingType.EventCreated,
    ),
    getSettingFamilyKey(
      SettingFamily.WebPushNotification,
      NotificationSettingType.EventUpdated,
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
        { prisma },
        { scope: SettingScope.Citizen, citizenId: citizen.id },
        citizenKeys,
      )
    ).values(),
  ]).toEqual([false, true, false, true, false, true, false]);
  expect(
    await readSettingValue({ prisma }, SettingKey.InboxAutoOpen, {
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
        { prisma },
        { scope: SettingScope.OAuthGrant, oauthGrantId: grant.id },
        toolKeys,
      )
    ).values(),
  ]).toEqual([false, true]);

  const switchedOffRows = await prisma.setting.findMany({
    where: {
      citizenId: citizen.id,
      ...getSwitchedOffSettingsWhere(SettingFamily.SeasonalTheme),
    },
    select: { key: true },
  });
  expect(
    toSwitchedOffMembers(SettingFamily.SeasonalTheme, switchedOffRows),
  ).toEqual([SeasonalEventKey.NewYear]);

  expect(
    await readSettingValue({ prisma }, SettingKey.HumanResourcesRoleIds),
  ).toEqual([role.id]);
  expect(
    await readSettingValue({ prisma }, SettingKey.AuecConversionRate),
  ).toBe(250);
  expect(
    await readSettingValue({ prisma }, SettingKey.WikiFeaturedPageIds),
  ).toEqual([otherPage.id, page.id]);
  expect(
    await readSettingValue({ prisma }, SettingKey.WikiDashboardPageId),
  ).toBe(page.id);
  expect(
    await readSettingValue({ prisma }, SettingKey.WikiIframeAllowlist),
  ).toEqual(["example.com"]);
  expect(
    (
      await readSettingValues({ prisma }, { scope: SettingScope.Admin }, [
        getSettingFamilyKey(
          SettingFamily.WikiPageLink,
          WikiPageLinkKey.Support,
        ),
      ])
    ).get("wiki.page_links.support"),
  ).toBe(otherPage.id);

  const settingCount = await prisma.setting.count();
  await runExpandMigration();
  expect(await prisma.setting.count()).toBe(settingCount);
});
