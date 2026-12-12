import { prisma } from "@sam-monorepo/database";
import {
  AuditEventType,
  NotificationSettingType,
  SettingFamily,
  SettingKey,
  SettingScope,
  getSettingFamilyKey,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.js";
import { findSettings, findSettingsInputSchema } from "./findSettings.js";
import {
  saveHostCheckedSettingInputSchema,
  saveSetting,
  saveSettingInputSchema,
} from "./saveSetting.js";
import {
  saveSettingSwitches,
  saveSettingSwitchesInputSchema,
} from "./saveSettingSwitches.js";

const EVENT_CREATED_KEY = getSettingFamilyKey(
  SettingFamily.WebPushNotification,
  NotificationSettingType.EventCreated,
);
const TASK_CREATED_KEY = getSettingFamilyKey(
  SettingFamily.WebPushNotification,
  NotificationSettingType.TaskCreated,
);

beforeEach(async () => {
  await truncateAllTables();
});

const createCitizenActor = async (permissionStrings: string[] = []) => {
  const citizen = await prisma.citizen.create({ data: { handle: "citizen" } });
  const user = await prisma.user.create({ data: {} });

  return createTestActor({
    userId: user.id,
    citizen: { id: citizen.id, handle: citizen.handle },
    permissionStrings,
  });
};

test("an admin setting needs its permission, keeps one row and removes it for the default", async () => {
  const { context, auditEvents } = createTestApplicationContext();
  const actor = await createCitizenActor(["silcSetting;manage"]);
  const save = (value: unknown, saveActor = actor) =>
    saveSetting(
      context,
      saveActor,
      saveSettingInputSchema.parse({
        key: SettingKey.AuecConversionRate,
        value,
      }),
    );

  await expect(save(250, await createCitizenActor())).rejects.toBeInstanceOf(
    ForbiddenError,
  );
  expect(() =>
    saveSettingInputSchema.parse({
      key: SettingKey.AuecConversionRate,
      value: 0,
    }),
  ).toThrow();

  expect(await save(250)).toMatchObject({ changed: true });
  expect(await save(300)).toMatchObject({ changed: true });
  expect(await save(300)).toMatchObject({ changed: false });
  expect(
    await prisma.setting.findMany({ select: { key: true, value: true } }),
  ).toEqual([{ key: SettingKey.AuecConversionRate, value: 300 }]);

  expect(await save(1)).toMatchObject({ changed: true });
  expect(await prisma.setting.count()).toBe(0);

  expect(auditEvents).toEqual(
    [
      [1, 250],
      [250, 300],
      [300, 1],
    ].map(([oldValue, newValue]) => ({
      type: AuditEventType.SETTING_UPDATED,
      data: {
        key: SettingKey.AuecConversionRate,
        scope: SettingScope.Admin,
        citizenId: null,
        oauthGrantId: null,
        oauthClientId: null,
        oldValue,
        newValue,
      },
      createdById: actor.userId,
    })),
  );
});

test("an admin setting refuses an id of a row that does not exist, and a read drops the id of a deleted row", async () => {
  const { context, auditEvents } = createTestApplicationContext();
  const actor = await createCitizenActor(["role;manage"]);
  const role = await prisma.role.create({ data: { name: "Human Resources" } });

  await expect(
    saveSetting(
      context,
      actor,
      saveSettingInputSchema.parse({
        key: SettingKey.HumanResourcesRoleIds,
        value: [role.id, "missingrole"],
      }),
    ),
  ).rejects.toBeInstanceOf(NotFoundError);
  expect(auditEvents).toEqual([]);

  await saveSetting(
    context,
    actor,
    saveSettingInputSchema.parse({
      key: SettingKey.HumanResourcesRoleIds,
      value: [role.id, role.id],
    }),
  );
  expect(
    await findSettings(
      context,
      actor,
      findSettingsInputSchema.parse({
        keys: [SettingKey.HumanResourcesRoleIds],
      }),
    ),
  ).toEqual([{ key: SettingKey.HumanResourcesRoleIds, value: [role.id] }]);

  await prisma.role.delete({ where: { id: role.id } });
  expect(
    await findSettings(
      context,
      actor,
      findSettingsInputSchema.parse({
        keys: [SettingKey.HumanResourcesRoleIds],
      }),
    ),
  ).toEqual([{ key: SettingKey.HumanResourcesRoleIds, value: [] }]);
});

test("the switches of a citizen keep a row only for a switched-off option", async () => {
  const { context, auditEvents } = createTestApplicationContext();
  const actor = await createCitizenActor();
  const otherActor = await createCitizenActor();
  const saveSwitches = (eventCreated: boolean, taskCreated: boolean) =>
    saveSettingSwitches(
      context,
      actor,
      saveSettingSwitchesInputSchema.parse({
        switches: [
          { key: EVENT_CREATED_KEY, enabled: eventCreated },
          { key: TASK_CREATED_KEY, enabled: taskCreated },
        ],
      }),
    );
  const read = (readActor = actor) =>
    findSettings(
      context,
      readActor,
      findSettingsInputSchema.parse({
        keys: [EVENT_CREATED_KEY, TASK_CREATED_KEY],
      }),
    );

  expect(await saveSwitches(false, true)).toEqual({
    changed_keys: [EVENT_CREATED_KEY],
  });
  expect(await read()).toEqual([
    { key: EVENT_CREATED_KEY, value: false },
    { key: TASK_CREATED_KEY, value: true },
  ]);
  expect(await read(otherActor)).toEqual([
    { key: EVENT_CREATED_KEY, value: true },
    { key: TASK_CREATED_KEY, value: true },
  ]);

  expect(await saveSwitches(true, false)).toEqual({
    changed_keys: [EVENT_CREATED_KEY, TASK_CREATED_KEY],
  });
  expect(
    await prisma.setting.findMany({
      select: { key: true, value: true, citizenId: true },
    }),
  ).toEqual([
    { key: TASK_CREATED_KEY, value: false, citizenId: actor.citizen?.id },
  ]);
  expect(auditEvents.map((event) => event.data)).toEqual([
    expect.objectContaining({ key: EVENT_CREATED_KEY, newValue: false }),
    expect.objectContaining({ key: EVENT_CREATED_KEY, newValue: true }),
    expect.objectContaining({ key: TASK_CREATED_KEY, newValue: false }),
  ]);

  const actorWithoutCitizen = createTestActor({ userId: actor.userId });
  expect(await read(actorWithoutCitizen)).toEqual([
    { key: EVENT_CREATED_KEY, value: true },
    { key: TASK_CREATED_KEY, value: true },
  ]);
  await expect(
    saveSettingSwitches(
      context,
      actorWithoutCitizen,
      saveSettingSwitchesInputSchema.parse({
        switches: [{ key: EVENT_CREATED_KEY, enabled: false }],
      }),
    ),
  ).rejects.toBeInstanceOf(ForbiddenError);
});

test("a setting of a connected AI client needs the owner of the grant and a host that checks the tool", async () => {
  const { context, auditEvents } = createTestApplicationContext();
  const owner = await prisma.user.create({ data: {} });
  const otherUser = await prisma.user.create({ data: {} });
  const grant = await prisma.oAuthGrant.create({
    data: {
      userId: owner.id,
      clientId: "https://client.example.com/metadata",
      clientName: "Client",
      redirectHost: "client.example.com",
      scope: "mcp",
      resource: "https://sam.example.com/api/mcp",
    },
  });
  const toolKey = getSettingFamilyKey(SettingFamily.McpTool, "delete_ship");
  const switchOff = (userId: string, oauthGrantId: string | null) =>
    saveSetting(
      context,
      createTestActor({ userId, permissionStrings: ["mcp;use"] }),
      saveHostCheckedSettingInputSchema.parse({
        key: toolKey,
        value: false,
        oauth_grant_id: oauthGrantId,
      }),
    );

  // Only the host knows the catalog of the tools
  expect(
    saveSettingInputSchema.safeParse({
      key: toolKey,
      value: false,
      oauth_grant_id: grant.id,
    }).success,
  ).toBe(false);
  expect(
    saveSettingSwitchesInputSchema.safeParse({
      switches: [{ key: toolKey, enabled: false }],
      oauth_grant_id: grant.id,
    }).success,
  ).toBe(false);

  await expect(switchOff(otherUser.id, grant.id)).rejects.toBeInstanceOf(
    NotFoundError,
  );
  await expect(switchOff(owner.id, null)).rejects.toBeInstanceOf(
    ValidationError,
  );
  await expect(
    saveSetting(
      context,
      createTestActor({ userId: owner.id }),
      saveHostCheckedSettingInputSchema.parse({
        key: toolKey,
        value: false,
        oauth_grant_id: grant.id,
      }),
    ),
  ).rejects.toBeInstanceOf(ForbiddenError);

  expect(await switchOff(owner.id, grant.id)).toMatchObject({ changed: true });
  expect(
    await prisma.setting.findMany({
      select: { key: true, value: true, oauthGrantId: true },
    }),
  ).toEqual([{ key: toolKey, value: false, oauthGrantId: grant.id }]);
  expect(auditEvents.map((event) => event.data)).toEqual([
    expect.objectContaining({
      oauthGrantId: grant.id,
      oauthClientId: grant.clientId,
    }),
  ]);
});

test("a read or a save refuses keys of different scopes", async () => {
  const { context } = createTestApplicationContext();
  const actor = await createCitizenActor(["silcSetting;manage"]);

  await expect(
    findSettings(
      context,
      actor,
      findSettingsInputSchema.parse({
        keys: [EVENT_CREATED_KEY, SettingKey.AuecConversionRate],
      }),
    ),
  ).rejects.toBeInstanceOf(ValidationError);
  expect(() =>
    saveSettingSwitchesInputSchema.parse({
      switches: [{ key: SettingKey.AuecConversionRate, enabled: false }],
    }),
  ).toThrow();
});
