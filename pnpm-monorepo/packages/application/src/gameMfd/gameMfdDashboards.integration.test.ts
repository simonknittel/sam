import { prisma } from "@sam-monorepo/database";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  CapabilityId,
  DASHBOARD_DOCUMENT_VERSION,
  DashboardAccentColor,
  DashboardSpacing,
  DashboardWidgetType,
  MAXIMUM_OWNED_DASHBOARDS,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  accessOwnerData,
  createAccessGrants,
  findAccessGrants,
  findAccessOwnerId,
} from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { runAgainstLockHolder } from "../../test/locks.js";
import { createCitizenActor } from "../../test/remoteControlProgram.js";
import { changeAccessGrants } from "../access/changeAccessGrants.js";
import { transferAccessOwner } from "../access/transferAccessOwner.js";
import type { Actor } from "../actor.js";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "../errors.js";
import { RemoteControlProgramErrorMessage } from "../remoteControlProgram/index.js";
import {
  createGameMfdDashboard,
  createGameMfdDashboardInputSchema,
} from "./createGameMfdDashboard.js";
import { deleteGameMfdDashboard } from "./deleteGameMfdDashboard.js";
import { duplicateGameMfdDashboard } from "./duplicateGameMfdDashboard.js";
import { GameMfdErrorMessage } from "./gameMfdErrors.js";
import {
  GameMfdDashboardRelation,
  listGameMfdDashboards,
} from "./listGameMfdDashboards.js";
import { lockAndCountOwnedGameMfdDashboards } from "./ownedGameMfdDashboards.js";
import { readGameMfdDashboard } from "./readGameMfdDashboard.js";
import {
  updateGameMfdDashboard,
  updateGameMfdDashboardInputSchema,
} from "./updateGameMfdDashboard.js";
import {
  watchGameMfdStates,
  watchGameMfdStatesInputSchema,
} from "./watchGameMfdStates.js";

const USE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];
const MANAGE_PERMISSIONS = [...USE_PERMISSIONS, "gameMfd;manage"];

const NOT_FOUND = new NotFoundError(GameMfdErrorMessage.DashboardNotFound);
const CHANGED = new ConflictError(GameMfdErrorMessage.DashboardChanged);

beforeEach(async () => {
  await truncateAllTables();
});

const createWidget = (fields: Prisma.InputJsonObject = {}) => ({
  id: crypto.randomUUID(),
  type: DashboardWidgetType.Fuel,
  x: 0,
  y: 0,
  width: 4,
  height: 2,
  label: null,
  ...fields,
});

const createDocument = (...widgets: readonly Prisma.InputJsonObject[]) => ({
  version: DASHBOARD_DOCUMENT_VERSION,
  pages: [
    {
      id: crypto.randomUUID(),
      name: "Pilot",
      columns: 12,
      rows: 8,
      situations: [],
      widgets,
    },
  ],
});

const createInput = (fields: Readonly<Record<string, unknown>> = {}) =>
  createGameMfdDashboardInputSchema.parse({
    name: "Pilot",
    accent_color: DashboardAccentColor.Amber,
    spacing: DashboardSpacing.Small,
    document: createDocument(createWidget()),
    ...fields,
  });

const createDashboard = async (
  owner: Actor,
  grants: readonly AccessGrant[] = [],
  name = "Pilot",
) => {
  const { id } = await createGameMfdDashboard(
    createTestApplicationContext().context,
    owner,
    createInput({ name }),
  );
  await createAccessGrants(
    { kind: AccessItemKind.GameMfdDashboard, id },
    grants,
  );

  return id;
};

const createOwnedRows = (owner: Actor, count: number) =>
  Promise.all(
    Array.from({ length: count }, (_, index) =>
      prisma.gameMfdDashboard.create({
        data: {
          name: `Dashboard ${index}`,
          accentColor: DashboardAccentColor.Ion,
          spacing: DashboardSpacing.Medium,
          document: createDocument(),
          ...accessOwnerData(
            AccessItemKind.GameMfdDashboard,
            owner.citizen!.id,
          ),
        },
        select: { id: true },
      }),
    ),
  );

const read = (actor: Actor, dashboardId: string) =>
  readGameMfdDashboard(createTestApplicationContext().context, actor, {
    dashboard_id: dashboardId,
  });

const save = (
  actor: Actor,
  dashboardId: string,
  expectedUpdatedAt: Date,
  fields: Readonly<Record<string, unknown>> = {},
  { context } = createTestApplicationContext(),
) =>
  updateGameMfdDashboard(
    context,
    actor,
    updateGameMfdDashboardInputSchema.parse({
      ...createInput(),
      dashboard_id: dashboardId,
      expected_updated_at: expectedUpdatedAt.toISOString(),
      ...fields,
    }),
  );

const viewGrantOf = (grantee: AccessGrant["grantee"]): AccessGrant => ({
  grantee,
  level: AccessLevel.View,
});

const EVERYONE_GRANT = viewGrantOf({ kind: AccessGranteeKind.Everyone });

describe("access", () => {
  test("the owner changes a dashboard, the grantees only see it, and the permission gives all dashboards", async () => {
    const role = await prisma.role.create({ data: { name: "Piloten" } });
    const [owner, citizen, member, stranger, manager] = await Promise.all([
      createCitizenActor("owner", USE_PERMISSIONS),
      createCitizenActor("citizen", USE_PERMISSIONS),
      createCitizenActor("member", USE_PERMISSIONS, [role.id]),
      createCitizenActor("stranger", USE_PERMISSIONS),
      createCitizenActor("manager", MANAGE_PERMISSIONS),
    ]);
    const ids = {
      citizen: await createDashboard(
        owner,
        [
          viewGrantOf({
            kind: AccessGranteeKind.Citizen,
            citizenId: citizen.citizen!.id,
          }),
        ],
        "A citizen",
      ),
      everyone: await createDashboard(owner, [EVERYONE_GRANT], "B everyone"),
      private: await createDashboard(owner, [], "C private"),
      role: await createDashboard(
        owner,
        [viewGrantOf({ kind: AccessGranteeKind.Role, roleId: role.id })],
        "D role",
      ),
    };
    const { context } = createTestApplicationContext();

    const { Own, Shared, Managed } = GameMfdDashboardRelation;
    const viewers = [
      {
        actor: owner,
        canManage: true,
        relations: { citizen: Own, everyone: Own, private: Own, role: Own },
      },
      {
        actor: citizen,
        canManage: false,
        relations: { citizen: Shared, everyone: Shared },
      },
      {
        actor: member,
        canManage: false,
        relations: { everyone: Shared, role: Shared },
      },
      {
        actor: stranger,
        canManage: false,
        relations: { everyone: Shared },
      },
      {
        actor: manager,
        canManage: true,
        relations: {
          citizen: Managed,
          everyone: Shared,
          private: Managed,
          role: Managed,
        },
      },
    ];

    for (const { actor, canManage, relations } of viewers) {
      const handle = actor.citizen!.handle!;
      const visibleRelations = new Map(Object.entries(relations));

      const entries = await listGameMfdDashboards(context, actor);
      expect(
        entries.map(({ id, relation, permissions }) => ({
          id,
          relation,
          canManage: permissions.canManage,
        })),
        handle,
      ).toEqual(
        Object.entries(ids).flatMap(([name, id]) => {
          const relation = visibleRelations.get(name);
          return relation ? [{ id, relation, canManage }] : [];
        }),
      );

      for (const [name, id] of Object.entries(ids)) {
        if (!visibleRelations.has(name)) {
          await expect(read(actor, id), handle).rejects.toThrow(NOT_FOUND);
          await expect(
            deleteGameMfdDashboard(context, actor, { dashboard_id: id }),
            handle,
          ).rejects.toThrow(NOT_FOUND);
          continue;
        }

        const { name: dashboardName, updatedAt } = await read(actor, id);
        const saveSameName = () =>
          save(actor, id, updatedAt, { name: dashboardName });
        if (canManage) {
          await expect(saveSameName(), handle).resolves.toEqual(
            expect.objectContaining({ id }),
          );
          continue;
        }

        await expect(saveSameName(), handle).rejects.toThrow(ForbiddenError);
        await expect(
          deleteGameMfdDashboard(context, actor, { dashboard_id: id }),
          handle,
        ).rejects.toThrow(ForbiddenError);
        await expect(
          changeAccessGrants(
            context,
            actor,
            { kind: AccessItemKind.GameMfdDashboard, id },
            () => [],
          ),
          handle,
        ).rejects.toThrow(ForbiddenError);
      }
    }
  });

  test("the owner shares without a share permission, and a removed grant leaves no access", async () => {
    const [owner, viewer] = await Promise.all([
      createCitizenActor("owner", USE_PERMISSIONS),
      createCitizenActor("viewer", USE_PERMISSIONS),
    ]);
    const id = await createDashboard(owner);
    const item = { kind: AccessItemKind.GameMfdDashboard, id } as const;
    const { updatedAt } = await read(owner, id);
    const { context } = createTestApplicationContext();

    await changeAccessGrants(context, owner, item, () => [EVERYONE_GRANT]);
    await expect(read(viewer, id)).resolves.toMatchObject({
      grants: [EVERYONE_GRANT],
      permissions: { canView: true, canManage: false },
    });

    await changeAccessGrants(context, owner, item, () => []);
    await expect(read(viewer, id)).rejects.toThrow(NOT_FOUND);
    await expect(listGameMfdDashboards(context, viewer)).resolves.toEqual([]);

    // An editor that was open during the change of the access can still save
    await expect(save(owner, id, updatedAt)).resolves.toBeDefined();
  });

  test("a deleted dashboard exists for nobody, not even for the owner and the managers", async () => {
    const [owner, manager] = await Promise.all([
      createCitizenActor("owner", USE_PERMISSIONS),
      createCitizenActor("manager", MANAGE_PERMISSIONS),
    ]);
    const id = await createDashboard(owner, [EVERYONE_GRANT]);
    const { context, auditEvents } = createTestApplicationContext();

    await deleteGameMfdDashboard(context, owner, { dashboard_id: id });

    expect(auditEvents).toEqual([
      {
        type: AuditEventType.GAME_MFD_DASHBOARD_DELETED,
        data: { dashboardId: id, name: "Pilot" },
        createdById: owner.userId,
      },
    ]);
    for (const actor of [owner, manager]) {
      await expect(read(actor, id)).rejects.toThrow(NOT_FOUND);
      await expect(listGameMfdDashboards(context, actor)).resolves.toEqual([]);
      await expect(
        duplicateGameMfdDashboard(context, actor, {
          source_dashboard_id: id,
          name: "Kopie",
        }),
      ).rejects.toThrow(NOT_FOUND);
    }
  });

  test("the app needs its permission and the switch of the Remote Control Program", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const id = await createDashboard(owner);
    const { updatedAt } = await read(owner, id);
    const withoutPermission = createTestActor({
      userId: owner.userId,
      citizen: owner.citizen,
      permissionStrings: ["login;manage", "gameMfd;manage"],
    });
    const turnedOff = createTestApplicationContext({
      isRemoteControlProgramTurnedOff: async () => true,
    });

    const { context } = createTestApplicationContext();
    for (const [testContext, actor, message] of [
      [
        context,
        withoutPermission,
        RemoteControlProgramErrorMessage.PermissionMissing,
      ],
      [
        turnedOff.context,
        owner,
        RemoteControlProgramErrorMessage.ProgramTurnedOff,
      ],
    ] as const)
      for (const run of [
        () => listGameMfdDashboards(testContext, actor),
        () => readGameMfdDashboard(testContext, actor, { dashboard_id: id }),
        () => createGameMfdDashboard(testContext, actor, createInput()),
        () =>
          save(
            actor,
            id,
            updatedAt,
            {},
            { ...turnedOff, context: testContext },
          ),
        () =>
          duplicateGameMfdDashboard(testContext, actor, {
            source_dashboard_id: id,
            name: "Kopie",
          }),
        () => deleteGameMfdDashboard(testContext, actor, { dashboard_id: id }),
      ])
        await expect(run()).rejects.toThrow(new ForbiddenError(message));
  });
});

describe("save", () => {
  test("a save from an old state is a conflict, also in parallel", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const id = await createDashboard(owner);
    const { updatedAt } = await read(owner, id);
    const testContext = createTestApplicationContext();

    const first = await save(
      owner,
      id,
      updatedAt,
      { name: "Kampf", spacing: DashboardSpacing.None },
      testContext,
    );
    await expect(save(owner, id, updatedAt)).rejects.toThrow(CHANGED);
    await expect(read(owner, id)).resolves.toMatchObject({
      name: "Kampf",
      accentColor: DashboardAccentColor.Amber,
      spacing: DashboardSpacing.None,
      updatedAt: first.updatedAt,
    });
    expect(testContext.auditEvents).toEqual([
      {
        type: AuditEventType.GAME_MFD_DASHBOARD_UPDATED,
        data: { dashboardId: id, previousName: "Pilot", name: "Kampf" },
        createdById: owner.userId,
      },
    ]);

    const results = await Promise.allSettled([
      save(owner, id, first.updatedAt),
      save(owner, id, first.updatedAt),
    ]);
    expect(results.map(({ status }) => status).toSorted()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(results.find(({ status }) => status === "rejected")).toMatchObject({
      reason: CHANGED,
    });
  });

  test("a save keeps and moves a widget of a newer release, but does not change or add one", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const id = await createDashboard(owner);
    const unknownWidget = createWidget({
      type: "radar",
      settings: { range: 5 },
    });
    const document = createDocument(unknownWidget);
    const { updatedAt } = await prisma.gameMfdDashboard.update({
      where: { id },
      data: { document, accentColor: "ultraviolet" },
      select: { updatedAt: true },
    });
    await expect(read(owner, id)).resolves.toMatchObject({
      document,
      accentColor: DashboardAccentColor.Ion,
    });

    for (const widgets of [
      [{ ...unknownWidget, settings: { range: 10 } }],
      [unknownWidget, createWidget({ type: "scanner", x: 6 })],
    ])
      await expect(
        save(owner, id, updatedAt, { document: createDocument(...widgets) }),
      ).rejects.toThrow(
        new ValidationError(GameMfdErrorMessage.WidgetNotAllowed),
      );

    const movedWidget = { ...unknownWidget, x: 3 };
    await save(owner, id, updatedAt, { document: createDocument(movedWidget) });
    const saved = await read(owner, id);
    expect(saved.document.pages[0]!.widgets).toEqual([movedWidget]);
  });
});

test("a viewer duplicates the configuration, and the copy is private", async () => {
  const [owner, viewer] = await Promise.all([
    createCitizenActor("owner", USE_PERMISSIONS),
    createCitizenActor("viewer", USE_PERMISSIONS),
  ]);
  const sourceId = await createDashboard(owner, [EVERYONE_GRANT]);
  const source = await read(owner, sourceId);
  const { context, auditEvents } = createTestApplicationContext();

  const copy = await duplicateGameMfdDashboard(context, viewer, {
    source_dashboard_id: sourceId,
    name: "Kopie",
  });

  await expect(read(viewer, copy.id)).resolves.toMatchObject({
    name: "Kopie",
    accentColor: source.accentColor,
    spacing: source.spacing,
    document: source.document,
    owner: { id: viewer.citizen!.id },
    grants: [],
  });
  await expect(read(owner, copy.id)).rejects.toThrow(NOT_FOUND);
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.GAME_MFD_DASHBOARD_DUPLICATED,
      data: {
        dashboardId: copy.id,
        name: "Kopie",
        sourceDashboardId: sourceId,
        sourceName: "Pilot",
      },
      createdById: viewer.userId,
    },
  ]);
});

describe("limit of the own dashboards", () => {
  test("a create, a copy and a transfer cannot exceed it, and a deleted dashboard does not count", async () => {
    const [owner, other] = await Promise.all([
      createCitizenActor("owner", USE_PERMISSIONS),
      createCitizenActor("other", USE_PERMISSIONS),
    ]);
    const [ownRow] = await createOwnedRows(owner, MAXIMUM_OWNED_DASHBOARDS);
    const otherId = await createDashboard(other, [EVERYONE_GRANT]);
    const { context, auditEvents } = createTestApplicationContext();
    const tooMany = new ConflictError(GameMfdErrorMessage.TooManyDashboards);
    const transfer = () =>
      transferAccessOwner(context, other, {
        item_kind: AccessItemKind.GameMfdDashboard,
        item_id: otherId,
        new_owner_id: owner.citizen!.id,
      });

    await expect(
      createGameMfdDashboard(context, owner, createInput()),
    ).rejects.toThrow(tooMany);
    await expect(
      duplicateGameMfdDashboard(context, owner, {
        source_dashboard_id: otherId,
        name: "Kopie",
      }),
    ).rejects.toThrow(tooMany);
    await expect(transfer()).rejects.toThrow(
      new ConflictError(GameMfdErrorMessage.NewOwnerHasTooManyDashboards),
    );
    const item = {
      kind: AccessItemKind.GameMfdDashboard,
      id: otherId,
    } as const;
    await expect(findAccessOwnerId(item)).resolves.toBe(other.citizen!.id);
    expect(auditEvents).toEqual([]);

    await deleteGameMfdDashboard(context, owner, { dashboard_id: ownRow!.id });
    await transfer();
    await expect(findAccessOwnerId(item)).resolves.toBe(owner.citizen!.id);
    await expect(findAccessGrants(item)).resolves.toEqual([EVERYONE_GRANT]);
  });

  test("a create waits for a parallel create of the same citizen", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    await createOwnedRows(owner, MAXIMUM_OWNED_DASHBOARDS - 1);
    const citizenId = owner.citizen!.id;

    const [, result] = await runAgainstLockHolder(
      async (transaction) => {
        await lockAndCountOwnedGameMfdDashboards(transaction, citizenId);
        await transaction.gameMfdDashboard.create({
          data: {
            name: "Letztes",
            accentColor: DashboardAccentColor.Ion,
            spacing: DashboardSpacing.Medium,
            document: createDocument(),
            ...accessOwnerData(AccessItemKind.GameMfdDashboard, citizenId),
          },
        });
      },
      () =>
        createGameMfdDashboard(
          createTestApplicationContext().context,
          owner,
          createInput(),
        ).catch((error: unknown) => error),
    );

    expect(result).toEqual(
      new ConflictError(GameMfdErrorMessage.TooManyDashboards),
    );
  });
});

test("the watch reads only the own states, whatever the client sends", async () => {
  const [viewer, other] = await Promise.all([
    createCitizenActor("viewer", USE_PERMISSIONS),
    createCitizenActor("other", USE_PERMISSIONS),
  ]);
  const input = watchGameMfdStatesInputSchema.parse({
    consumer_id: crypto.randomUUID(),
    owner_citizen_ids: [other.citizen!.id],
    capability_ids: [CapabilityId.PlayerStatus, CapabilityId.GameSession],
    renew_lease: false,
  });

  const { states } = await watchGameMfdStates(
    createTestApplicationContext().context,
    viewer,
    input,
  );

  expect(
    states.map(({ ownerId, capabilityId }) => ({ ownerId, capabilityId })),
  ).toEqual(
    [CapabilityId.PlayerStatus, CapabilityId.GameSession].map(
      (capabilityId) => ({ ownerId: viewer.citizen!.id, capabilityId }),
    ),
  );
});
