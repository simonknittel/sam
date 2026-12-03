import { prisma } from "@sam-monorepo/database";
import { AuditEventType } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.js";
import {
  createGamePatch,
  createGamePatchInputSchema,
} from "./createGamePatch.js";
import { deleteGamePatch } from "./deleteGamePatch.js";
import { GamePatchErrorMessage } from "./gamePatchErrors.js";
import {
  listGamePatches,
  listGamePatchesInputSchema,
} from "./listGamePatches.js";
import {
  updateGamePatch,
  updateGamePatchInputSchema,
} from "./updateGamePatch.js";

const createManager = async () => {
  const citizen = await prisma.citizen.create({ data: { handle: "manager" } });

  return createTestActor({
    userId: "manager",
    citizen: { id: citizen.id, handle: citizen.handle },
    permissionStrings: ["gamePatch;manage"],
  });
};

/** The tools and the app parse the input before the use case */
const create = (context: ApplicationContext, actor: Actor, input: object) =>
  createGamePatch(context, actor, createGamePatchInputSchema.parse(input));

const update = (context: ApplicationContext, actor: Actor, input: object) =>
  updateGamePatch(context, actor, updateGamePatchInputSchema.parse(input));

const list = (context: ApplicationContext, actor: Actor, input: object = {}) =>
  listGamePatches(context, actor, listGamePatchesInputSchema.parse(input));

beforeEach(async () => {
  await truncateAllTables();
});

test("the writes require gamePatch;manage, and the list needs no permission", async () => {
  const patch = await prisma.gamePatch.create({
    data: { version: "4.10", releasedAt: new Date("2026-08-26T17:00:00Z") },
  });
  const actor = createTestActor({ userId: "reader" });
  const { context, auditEvents } = createTestApplicationContext();

  const writes = [
    () =>
      create(context, actor, {
        version: "4.10.1",
        released_at: "2026-09-16T17:00:00Z",
      }),
    () => update(context, actor, { game_patch_id: patch.id, is_wipe: true }),
    () => deleteGamePatch(context, actor, { game_patch_id: patch.id }),
  ];
  for (const write of writes)
    await expect(write()).rejects.toThrow(ForbiddenError);

  expect(await list(context, actor)).toEqual({
    patches: [
      {
        id: patch.id,
        version: "4.10",
        name: null,
        released_at: "2026-08-26T17:00:00.000Z",
        is_wipe: false,
      },
    ],
    next_cursor: null,
  });
  expect(auditEvents).toEqual([]);
});

test("a manager creates, changes and deletes patches, and only a real change writes an audit event", async () => {
  const manager = await createManager();
  const { context, auditEvents } = createTestApplicationContext();

  const vanduul = await create(context, manager, {
    version: " 4.10.3 ",
    name: " Vanduul Incursion ",
    released_at: "2026-11-12T18:00:00+01:00",
    is_wipe: true,
  });
  const orison = await create(context, manager, {
    version: "4.10",
    name: "",
    released_at: "2026-08-26T19:00:00+02:00",
  });
  expect(vanduul).toEqual({
    id: expect.any(String),
    version: "4.10.3",
    name: "Vanduul Incursion",
    released_at: "2026-11-12T17:00:00.000Z",
    is_wipe: true,
  });
  expect(orison).toEqual({
    id: expect.any(String),
    version: "4.10",
    name: null,
    released_at: "2026-08-26T17:00:00.000Z",
    is_wipe: false,
  });
  expect(
    await prisma.gamePatch.findUniqueOrThrow({
      where: { id: vanduul.id },
      select: { createdById: true, updatedById: true },
    }),
  ).toEqual({
    createdById: manager.citizen?.id,
    updatedById: manager.citizen?.id,
  });

  // The oldest release first, one page after the other
  const firstPage = await list(context, manager, { limit: 1 });
  expect(firstPage).toEqual({ patches: [orison], next_cursor: orison.id });
  expect(
    await list(context, manager, { limit: 1, cursor: firstPage.next_cursor }),
  ).toEqual({ patches: [vanduul], next_cursor: null });

  expect(
    await update(context, manager, {
      game_patch_id: orison.id,
      version: "4.10",
      name: null,
      released_at: "2026-08-26T17:00:00Z",
      is_wipe: false,
    }),
  ).toEqual(orison);

  const renamedOrison = await update(context, manager, {
    game_patch_id: orison.id,
    name: "Siege of Orison",
  });
  expect(renamedOrison).toEqual({ ...orison, name: "Siege of Orison" });
  expect(
    await update(context, manager, {
      game_patch_id: vanduul.id,
      version: "4.10.4",
      name: "",
      released_at: "2026-11-13T17:00:00Z",
      is_wipe: false,
    }),
  ).toEqual({
    id: vanduul.id,
    version: "4.10.4",
    name: null,
    released_at: "2026-11-13T17:00:00.000Z",
    is_wipe: false,
  });

  expect(
    await deleteGamePatch(context, manager, { game_patch_id: orison.id }),
  ).toEqual(renamedOrison);
  expect((await list(context, manager)).patches).toEqual([
    expect.objectContaining({ id: vanduul.id }),
  ]);

  expect(auditEvents).toEqual([
    {
      type: AuditEventType.GAME_PATCH_CREATED,
      data: {
        gamePatchId: vanduul.id,
        version: "4.10.3",
        name: "Vanduul Incursion",
        releasedAt: new Date("2026-11-12T17:00:00Z"),
        isWipe: true,
      },
      createdById: "manager",
    },
    {
      type: AuditEventType.GAME_PATCH_CREATED,
      data: {
        gamePatchId: orison.id,
        version: "4.10",
        name: null,
        releasedAt: new Date("2026-08-26T17:00:00Z"),
        isWipe: false,
      },
      createdById: "manager",
    },
    {
      type: AuditEventType.GAME_PATCH_UPDATED,
      data: {
        gamePatchId: orison.id,
        previousVersion: "4.10",
        newVersion: "4.10",
        previousName: null,
        newName: "Siege of Orison",
        previousReleasedAt: new Date("2026-08-26T17:00:00Z"),
        newReleasedAt: new Date("2026-08-26T17:00:00Z"),
        previousIsWipe: false,
        newIsWipe: false,
      },
      createdById: "manager",
    },
    {
      type: AuditEventType.GAME_PATCH_UPDATED,
      data: {
        gamePatchId: vanduul.id,
        previousVersion: "4.10.3",
        newVersion: "4.10.4",
        previousName: "Vanduul Incursion",
        newName: null,
        previousReleasedAt: new Date("2026-11-12T17:00:00Z"),
        newReleasedAt: new Date("2026-11-13T17:00:00Z"),
        previousIsWipe: true,
        newIsWipe: false,
      },
      createdById: "manager",
    },
    {
      type: AuditEventType.GAME_PATCH_DELETED,
      data: {
        gamePatchId: orison.id,
        version: "4.10",
        name: "Siege of Orison",
        releasedAt: new Date("2026-08-26T17:00:00Z"),
        isWipe: false,
      },
      createdById: "manager",
    },
  ]);
});

test("a version of a different patch gives a ValidationError, and a missing patch a NotFoundError", async () => {
  const manager = await createManager();
  const { context, auditEvents } = createTestApplicationContext();
  const patch = await create(context, manager, {
    version: "4.10.3",
    released_at: "2026-11-12T17:00:00Z",
  });
  const otherPatch = await create(context, manager, {
    version: "4.10.2",
    released_at: "2026-10-09T17:00:00Z",
  });
  auditEvents.length = 0;

  await expect(
    create(context, manager, {
      version: "4.10.3",
      released_at: "2026-11-13T17:00:00Z",
    }),
  ).rejects.toThrow(new ValidationError(GamePatchErrorMessage.VersionTaken));
  await expect(
    update(context, manager, {
      game_patch_id: otherPatch.id,
      version: "4.10.3",
    }),
  ).rejects.toThrow(new ValidationError(GamePatchErrorMessage.VersionTaken));

  await deleteGamePatch(context, manager, { game_patch_id: patch.id });
  auditEvents.length = 0;
  await expect(
    update(context, manager, { game_patch_id: patch.id, is_wipe: true }),
  ).rejects.toThrow(new NotFoundError(GamePatchErrorMessage.NotFound));
  await expect(
    deleteGamePatch(context, manager, { game_patch_id: patch.id }),
  ).rejects.toThrow(new NotFoundError(GamePatchErrorMessage.NotFound));

  expect(auditEvents).toEqual([]);
  expect(
    await prisma.gamePatch.findMany({ select: { version: true } }),
  ).toEqual([{ version: "4.10.2" }]);
});

test("the input schema takes only numbers with dots as the version", () => {
  for (const version of ["4.10", "4.10.3", "3.24.3.1"])
    expect(
      createGamePatchInputSchema.safeParse({
        version,
        released_at: "2026-11-12T17:00:00Z",
      }).success,
    ).toBe(true);

  for (const version of ["4", "Alpha 4.10.3", "4.10.3a", "4..10", "4.10."])
    expect(
      createGamePatchInputSchema.safeParse({
        version,
        released_at: "2026-11-12T17:00:00Z",
      }).success,
    ).toBe(false);
});
