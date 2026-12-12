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
import { beforeEach, expect, test } from "vitest";
import { TEST_NOW } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  readSettingValue,
  readSettingValues,
  selectSwitchedOffSettings,
  toSwitchedOffMembers,
} from "./readSettings.js";

const EXPAND_MIGRATION = new URL(
  "../../../database/prisma/migrations/20261212163000_settings/migration.sql",
  import.meta.url,
);

/** Runs the statements one by one, like `prisma migrate deploy` */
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
});

test("the copy leaves out the old rows with the default", async () => {
  const disabledAt = `'${TEST_NOW.toISOString()}'`;
  for (const statement of [
    `INSERT INTO "IamSetting" ("key", "value", "updatedAt") VALUES ('HUMAN_RESOURCES_ROLE_IDS', '[]', ${disabledAt})`,
    `INSERT INTO "SilcSetting" ("key", "value", "updatedAt") VALUES ('AUEC_CONVERSION_RATE', '1', ${disabledAt})`,
    `INSERT INTO "WikiSetting" ("key", "value", "updatedAt") VALUES ('featuredPages', '[]', ${disabledAt}), ('iframeAllowlist', '[]', ${disabledAt}), ('dashboardPage', 'null', ${disabledAt})`,
  ])
    await prisma.$executeRawUnsafe(statement);

  await runExpandMigration();

  expect(await prisma.setting.count()).toBe(0);
});
