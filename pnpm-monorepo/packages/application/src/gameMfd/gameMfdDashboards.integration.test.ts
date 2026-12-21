import { prisma } from "@sam-monorepo/database";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  CapabilityId,
  createDashboardTemplateDocument,
  createDefaultWidget,
  DASHBOARD_DOCUMENT_VERSION,
  DashboardAccentColor,
  DashboardGroupSource,
  DashboardSpacing,
  DashboardTemplateId,
  DashboardWidgetType,
  DEFAULT_DASHBOARD_ACCENT_COLOR,
  DEFAULT_DASHBOARD_SPACING,
  isSameAccessGrants,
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
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.js";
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
  listGameMfdDashboardPage,
  listGameMfdDashboards,
} from "./listGameMfdDashboards.js";
import { lockAndCountOwnedGameMfdDashboards } from "./ownedGameMfdDashboards.js";
import { readGameMfdDashboard } from "./readGameMfdDashboard.js";
import {
  updateGameMfdDashboard,
  updateGameMfdDashboardInputSchema,
} from "./updateGameMfdDashboard.js";
import {
  GameMfdSharesAction,
  updateGameMfdDashboardShares,
  updateGameMfdDashboardSharesInputSchema,
} from "./updateGameMfdDashboardShares.js";
import {
  watchGameMfdStates,
  watchGameMfdStatesInputSchema,
} from "./watchGameMfdStates.js";

const USE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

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
    spacing: DashboardSpacing.Small,
    document: createDocument(
      createWidget({ accent_color: DashboardAccentColor.Amber }),
    ),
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
  test("the owner changes a dashboard, the grantees only see it, and the admin mode gives no access", async () => {
    const role = await prisma.role.create({ data: { name: "Piloten" } });
    const [owner, citizen, member, stranger] = await Promise.all([
      createCitizenActor("owner", USE_PERMISSIONS),
      createCitizenActor("citizen", USE_PERMISSIONS),
      createCitizenActor("member", USE_PERMISSIONS, [role.id]),
      createCitizenActor("stranger", USE_PERMISSIONS),
    ]);
    const admin = createTestActor({
      userId: stranger.userId,
      citizen: stranger.citizen,
      adminMode: true,
    });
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

    const { Own, Shared } = GameMfdDashboardRelation;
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
        actor: admin,
        canManage: false,
        relations: { everyone: Shared },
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

  test("a change of the shares adds and removes only the given ones", async () => {
    const role = await prisma.role.create({ data: { name: "Piloten" } });
    const [owner, first, second] = await Promise.all([
      createCitizenActor("owner", [
        ...USE_PERMISSIONS,
        "otherRole;read;roleId=*",
      ]),
      createCitizenActor("first", USE_PERMISSIONS),
      createCitizenActor("second", USE_PERMISSIONS),
    ]);
    const id = await createDashboard(owner);
    const { context, auditEvents } = createTestApplicationContext();
    const change = (
      actor: Actor,
      action: GameMfdSharesAction,
      shares: Readonly<Record<string, unknown>>,
    ) =>
      updateGameMfdDashboardShares(
        context,
        actor,
        updateGameMfdDashboardSharesInputSchema.parse({
          dashboard_id: id,
          action,
          ...shares,
        }),
      );
    const { Add, Remove } = GameMfdSharesAction;
    const citizenIds = [owner, first, second].map(({ citizen }) => citizen!.id);

    await change(owner, Add, { everyone: true, role_ids: [role.id] });
    await change(owner, Add, { citizen_ids: citizenIds });
    await change(owner, Add, { citizen_ids: citizenIds });
    await change(owner, Remove, {
      everyone: true,
      citizen_ids: [owner.citizen!.id, first.citizen!.id],
    });

    await expect(read(owner, id)).resolves.toMatchObject({
      owner: { id: owner.citizen!.id },
      grants: expect.toSatisfy((grants: readonly AccessGrant[]) =>
        isSameAccessGrants(grants, [
          viewGrantOf({ kind: AccessGranteeKind.Role, roleId: role.id }),
          viewGrantOf({
            kind: AccessGranteeKind.Citizen,
            citizenId: second.citizen!.id,
          }),
        ]),
      ),
      grantedCitizens: [{ id: second.citizen!.id, handle: "second" }],
    });
    // The repeated change writes nothing
    expect(auditEvents.map(({ type }) => type)).toEqual(
      Array.from({ length: 3 }, () => AuditEventType.ACCESS_GRANTS_REPLACED),
    );
    await expect(change(second, Remove, { everyone: true })).rejects.toThrow(
      ForbiddenError,
    );
    await expect(change(first, Add, { everyone: true })).rejects.toThrow(
      NOT_FOUND,
    );
  });

  test("the pages of the list give each dashboard once", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const rows = await createOwnedRows(owner, 3);
    const { context } = createTestApplicationContext();

    const first = await listGameMfdDashboardPage(context, owner, { limit: 2 });
    const second = await listGameMfdDashboardPage(context, owner, {
      limit: 2,
      cursor: first.nextCursor!,
    });

    expect([first, second].map(({ dashboards }) => dashboards.length)).toEqual([
      2, 1,
    ]);
    expect(
      [first, second].flatMap(({ dashboards }) =>
        dashboards.map((dashboard) => dashboard.id),
      ),
    ).toEqual(rows.map((row) => row.id));
    expect(second.nextCursor).toBeNull();
  });

  test("a deleted dashboard exists for nobody, not even for the owner", async () => {
    const [owner, viewer] = await Promise.all([
      createCitizenActor("owner", USE_PERMISSIONS),
      createCitizenActor("viewer", USE_PERMISSIONS),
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
    for (const actor of [owner, viewer]) {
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
      permissionStrings: ["login;manage"],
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

  test("a create has the default look, also for a widget without a color, and a save changes only the given fields", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const { context } = createTestApplicationContext();
    const widget = createWidget();
    const document = createDocument(widget);
    const { id, updatedAt } = await createGameMfdDashboard(
      context,
      owner,
      createGameMfdDashboardInputSchema.parse({ name: "Pilot", document }),
    );

    await updateGameMfdDashboard(
      context,
      owner,
      updateGameMfdDashboardInputSchema.parse({
        dashboard_id: id,
        expected_updated_at: updatedAt.toISOString(),
        name: "Kampf",
      }),
    );

    const saved = await read(owner, id);
    expect(saved).toMatchObject({
      name: "Kampf",
      spacing: DEFAULT_DASHBOARD_SPACING,
    });
    expect(saved.document.pages[0]!.widgets).toEqual([
      { ...widget, accent_color: DEFAULT_DASHBOARD_ACCENT_COLOR },
    ]);
  });

  test("the error of a wrong document tells the page, the widget and the rule of each problem", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const [narrow, unknown] = [
      createWidget({ width: 1 }),
      createWidget({ type: "radar", x: 6 }),
    ];

    await expect(
      createGameMfdDashboard(
        createTestApplicationContext().context,
        owner,
        createInput({
          document: createDocument(
            narrow,
            createWidget({ type: DashboardWidgetType.Action, y: 4 }),
            unknown,
          ),
        }),
      ),
    ).rejects.toMatchObject({
      message: GameMfdErrorMessage.WidgetNotAllowed,
      details: [
        `document.pages.0.widgets.0.width (fuel widget ${narrow!.id} on the page "Pilot"): The type fuel has a width of 3 to 8 columns`,
        expect.stringMatching(
          /^document\.pages\.0\.widgets\.1\.action_name \(action widget /,
        ),
        expect.stringMatching(
          /^document\.pages\.0\.widgets\.1\.hold_milliseconds \(action widget /,
        ),
        `document.pages.0.widgets.2.type (radar widget ${unknown!.id} on the page "Pilot"): The type of the widget does not exist`,
      ],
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
      data: { document },
      select: { updatedAt: true },
    });
    await expect(read(owner, id)).resolves.toMatchObject({ document });

    for (const widgets of [
      [{ ...unknownWidget, settings: { range: 10 } }],
      [unknownWidget, createWidget({ type: "scanner", x: 6 })],
    ])
      await expect(
        save(owner, id, updatedAt, { document: createDocument(...widgets) }),
      ).rejects.toMatchObject({
        name: "ValidationError",
        message: GameMfdErrorMessage.WidgetNotAllowed,
      });

    const movedWidget = { ...unknownWidget, x: 3 };
    await save(owner, id, updatedAt, { document: createDocument(movedWidget) });
    const saved = await read(owner, id);
    expect(saved.document.pages[0]!.widgets).toEqual([movedWidget]);
  });

  test("a save refuses a new selected citizen that does not exist, and the read gives the names of the selected citizens", async () => {
    const owner = await createCitizenActor("owner", USE_PERMISSIONS);
    const [first, second, deleted] = await Promise.all(
      ["first", "second", "deleted"].map((handle) =>
        prisma.citizen.create({
          data: { handle },
          select: { id: true, handle: true },
        }),
      ),
    );
    await prisma.citizen.update({
      where: { id: deleted!.id },
      data: { deletedAt: new Date() },
    });
    const unknownCitizenId = "unknowncitizen";
    const widgetId = crypto.randomUUID();
    const createGroupDocument = (
      citizenIds: readonly string[],
      label: string | null = null,
    ) =>
      createDocument(
        createWidget({
          ...createDefaultWidget(
            DashboardWidgetType.Group,
            { id: widgetId, x: 0, y: 0, width: 6, height: 4 },
            [],
          ),
          source: DashboardGroupSource.Selection,
          citizen_ids: [...citizenIds],
          label,
        }),
      );
    const toDetail = (index: number, citizenId: string) =>
      `document.pages.0.widgets.0.citizen_ids.${index} (group widget ${widgetId} on the page "Pilot"): The citizen ${citizenId} does not exist or is deleted. Use the id of an existing citizen.`;
    const { context } = createTestApplicationContext();

    await expect(
      createGameMfdDashboard(
        context,
        owner,
        createInput({
          document: createGroupDocument([
            first!.id,
            unknownCitizenId,
            deleted!.id,
          ]),
        }),
      ),
    ).rejects.toMatchObject({
      message: GameMfdErrorMessage.WidgetNotAllowed,
      details: [toDetail(1, unknownCitizenId), toDetail(2, deleted!.id)],
    });

    const { id, updatedAt } = await createGameMfdDashboard(
      context,
      owner,
      createInput({ document: createGroupDocument([second!.id, first!.id]) }),
    );
    await expect(read(owner, id)).resolves.toMatchObject({
      groupCitizens: [second, first],
    });

    // A deleted citizen of the stored document stays allowed, but leaves the list
    await prisma.citizen.update({
      where: { id: second!.id },
      data: { deletedAt: new Date() },
    });
    const saved = await save(owner, id, updatedAt, {
      document: createGroupDocument([second!.id, first!.id], "Staffel"),
    });
    await expect(read(owner, id)).resolves.toMatchObject({
      groupCitizens: [first],
    });
    await expect(
      save(owner, id, saved.updatedAt, {
        document: createGroupDocument([first!.id, unknownCitizenId]),
      }),
    ).rejects.toMatchObject({
      message: GameMfdErrorMessage.WidgetNotAllowed,
      details: [toDetail(1, unknownCitizenId)],
    });
  });
});

test("a template gives a new document, and a create needs exactly one of a template and a document", async () => {
  const owner = await createCitizenActor("owner", USE_PERMISSIONS);
  const { context } = createTestApplicationContext();
  const createFromTemplate = async () => {
    const { id } = await createGameMfdDashboard(
      context,
      owner,
      createGameMfdDashboardInputSchema.parse({
        name: "Zu Fuß",
        template_id: DashboardTemplateId.OnFoot,
      }),
    );

    return (await read(owner, id)).document;
  };

  const [first, second] = [
    await createFromTemplate(),
    await createFromTemplate(),
  ];
  const expected = createDashboardTemplateDocument(DashboardTemplateId.OnFoot);
  for (const document of [first, second])
    expect(
      document.pages.map(({ name, widgets }) => [
        name,
        widgets.map(({ type }) => type),
      ]),
    ).toEqual(
      expected.pages.map(({ name, widgets }) => [
        name,
        widgets.map(({ type }) => type),
      ]),
    );
  expect(first.pages[0]!.id).not.toBe(second.pages[0]!.id);

  for (const fields of [
    {},
    { template_id: DashboardTemplateId.Empty, document: createDocument() },
  ])
    expect(
      createGameMfdDashboardInputSchema
        .safeParse({ name: "Pilot", ...fields })
        .error?.issues.map(({ message }) => message),
    ).toEqual(["Give exactly one of template_id and document"]);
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
