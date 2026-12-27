import { prisma } from "@sam-monorepo/database";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AppTag,
  AuditEventType,
  ExternalAppIcon,
  toExternalAppKey,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { createAccessGrants, findAccessGrants } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { createCitizenWithPermissions } from "../../test/citizensWithPermissions.js";
import { truncateAllTables } from "../../test/database.js";
import { ForbiddenError, NotFoundError, ValidationError } from "../errors.js";
import { assignExternalAppImage } from "./assignExternalAppImage.js";
import {
  createExternalApp,
  createExternalAppInputSchema,
} from "./createExternalApp.js";
import { deleteExternalApp } from "./deleteExternalApp.js";
import { ExternalAppErrorMessage } from "./externalAppErrors.js";
import {
  canUseExternalAppAdministration,
  findEditableExternalApp,
  findEditableExternalApps,
  findExternalAppBySlug,
  findPublishedExternalApps,
} from "./findExternalApps.js";
import {
  listExternalApps,
  listExternalAppsInputSchema,
} from "./listExternalApps.js";
import {
  updateExternalApp,
  updateExternalAppInputSchema,
} from "./updateExternalApp.js";
import {
  ExternalAppAccessAction,
  updateExternalAppAccess,
  updateExternalAppAccessInputSchema,
  updateExternalAppTeam,
  updateExternalAppVisibility,
} from "./updateExternalAppAccess.js";

const NOT_FOUND = new NotFoundError(ExternalAppErrorMessage.NotFound);
const NOT_EDITABLE = new ForbiddenError(ExternalAppErrorMessage.NotEditable);

const START_PAGE = {
  slug: "",
  title: "Payslip",
  url: "https://payslip.example.org/start",
};

const CREATE_PAGE = {
  slug: "new",
  title: "Neue Abrechnung",
  url: "https://payslip.example.org/new",
  is_in_create_menu: true,
};

const createCitizenTestActor = async (
  handle: string,
  permissionStrings: readonly string[] = [],
  roleIds: readonly string[] = [],
) => {
  const citizen = await createCitizenWithPermissions(
    handle,
    permissionStrings,
    roleIds,
    { user: { create: {} } },
  );

  return createTestActor({
    userId: citizen.userId!,
    citizen,
    permissionStrings,
    roleIds,
  });
};

const createManager = (permissionStrings: readonly string[] = []) =>
  createCitizenTestActor("manager", [
    "externalApp;manage",
    ...permissionStrings,
  ]);

const createApp = async (fields: Readonly<Record<string, unknown>> = {}) => {
  const manager = createTestActor({
    userId: "creator",
    permissionStrings: ["externalApp;manage"],
  });

  return createExternalApp(
    createTestApplicationContext().context,
    manager,
    createExternalAppInputSchema.parse({
      name: "SC Payslip",
      is_published: true,
      iframe: { pages: [START_PAGE] },
      ...fields,
    }),
  );
};

const parseUpdate = (
  externalAppId: string,
  fields: Readonly<Record<string, unknown>>,
) =>
  updateExternalAppInputSchema.parse({
    external_app_id: externalAppId,
    ...fields,
  });

const toItem = (id: string) =>
  ({ kind: AccessItemKind.ExternalApp, id }) as const;

const addTeamMember = (externalAppId: string, citizenId: string) =>
  createAccessGrants(toItem(externalAppId), [
    {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId },
      level: AccessLevel.Edit,
    },
  ]);

beforeEach(async () => {
  await truncateAllTables();
});

describe("createExternalApp", () => {
  test("creates an app with an iframe that everyone can open", async () => {
    const { context, auditEvents } = createTestApplicationContext();
    const manager = await createManager();

    const app = await createExternalApp(
      context,
      manager,
      createExternalAppInputSchema.parse({
        name: "SC Payslip",
        description: "Abrechnungen teilen",
        icon: ExternalAppIcon.Invoice,
        tags: [AppTag.Economics, AppTag.Economics],
        is_featured: true,
        is_published: true,
        iframe: {
          allow: "clipboard-write",
          sandbox: "",
          token: {
            audience: "https://payslip.example.org",
            permission_resources: ["event"],
          },
          pages: [START_PAGE, CREATE_PAGE],
        },
      }),
    );

    expect(app).toMatchObject({
      slug: "sc-payslip",
      url: "https://sam.example.com/app/external/sc-payslip",
      tags: [AppTag.Economics],
      is_featured: true,
      is_published: true,
      settings: {
        visibility: { everyone: true, role_ids: [], hidden_role_count: 0 },
        iframe: {
          allow: "clipboard-write",
          sandbox: null,
          token: {
            audience: "https://payslip.example.org",
            permission_resources: ["event"],
          },
          pages: [{ ...START_PAGE, is_in_create_menu: false }, CREATE_PAGE],
        },
      },
    });
    expect(auditEvents).toEqual([
      expect.objectContaining({
        type: AuditEventType.EXTERNAL_APP_CREATED,
        createdById: manager.userId,
        data: {
          externalAppId: app.id,
          externalApp: expect.objectContaining({ slug: "sc-payslip" }),
        },
      }),
    ]);

    const user = await createCitizenTestActor("user");
    await expect(findPublishedExternalApps(context, user)).resolves.toEqual([
      expect.objectContaining({
        canOpen: true,
        slug: "sc-payslip",
        createMenuPages: [{ slug: "new", title: "Neue Abrechnung" }],
      }),
    ]);
  });

  test("refuses a user without the permission, a used slug and a URL of SAM", async () => {
    const { context, auditEvents } = createTestApplicationContext();
    await createApp();
    const manager = await createManager();
    const user = await createCitizenTestActor("user");
    const parse = (fields: Readonly<Record<string, unknown>>) =>
      createExternalAppInputSchema.parse({ name: "Other", ...fields });

    await expect(
      createExternalApp(context, user, parse({})),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      createExternalApp(context, manager, parse({ slug: "sc-payslip" })),
    ).rejects.toEqual(
      new ValidationError(ExternalAppErrorMessage.NameOrSlugTaken),
    );
    for (const url of [
      "https://sam.example.com/app",
      "https://sam.example.com./app",
      "https:sam.example.com/app",
    ])
      await expect(
        createExternalApp(
          context,
          manager,
          parse({ iframe: { pages: [{ ...START_PAGE, url }] } }),
        ),
      ).rejects.toEqual(new ValidationError(ExternalAppErrorMessage.UrlOfSam));

    await expect(prisma.externalApp.count()).resolves.toBe(1);
    expect(auditEvents).toEqual([]);
  });

  test.each([
    ["a URL without https", [{ ...START_PAGE, url: "http://example.org" }]],
    ["a script URL", [{ ...START_PAGE, url: "javascript:alert(1)" }]],
    ["no start page", [CREATE_PAGE]],
    ["a second start page", [START_PAGE, START_PAGE]],
    [
      "the slug of the about page",
      [START_PAGE, { ...CREATE_PAGE, slug: "about" }],
    ],
    ["a repeated slug", [START_PAGE, CREATE_PAGE, CREATE_PAGE]],
  ])("the input refuses %s", (_description, pages) => {
    expect(
      createExternalAppInputSchema.safeParse({ name: "App", iframe: { pages } })
        .success,
    ).toBe(false);
  });
});

describe("the visibility", () => {
  test("a restricted app is redacted for the others", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp({ description: "Intern" });
    const role = await prisma.role.create({ data: { name: "Economy" } });
    const manager = await createManager([`otherRole;read;roleId=${role.id}`]);
    await updateExternalAppVisibility(context, manager, {
      external_app_id: app.id,
      everyone: false,
      role_ids: [role.id],
    });

    const member = await createCitizenTestActor("member", [], [role.id]);
    const user = await createCitizenTestActor("user");

    await expect(findPublishedExternalApps(context, member)).resolves.toEqual([
      expect.objectContaining({ canOpen: true, slug: app.slug }),
    ]);
    await expect(
      findExternalAppBySlug(context, member, app.slug),
    ).resolves.toMatchObject({ name: "SC Payslip" });

    await expect(findPublishedExternalApps(context, user)).resolves.toEqual([
      {
        id: app.id,
        name: "SC Payslip",
        tags: [],
        isFeatured: false,
        canOpen: false,
      },
    ]);
    await expect(
      findExternalAppBySlug(context, user, app.slug),
    ).resolves.toBeNull();
    await expect(
      listExternalApps(context, user, listExternalAppsInputSchema.parse({})),
    ).resolves.toEqual({ external_apps: [], next_cursor: null });
  });

  test("only the team and the managers open a draft", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp({ is_published: false });
    const teamMember = await createCitizenTestActor("team");
    await addTeamMember(app.id, teamMember.citizen!.id);
    const manager = await createManager();
    const user = await createCitizenTestActor("user");

    await expect(
      findExternalAppBySlug(context, teamMember, app.slug),
    ).resolves.toMatchObject({ team: [{ handle: "team" }] });
    await expect(
      findExternalAppBySlug(context, manager, app.slug),
    ).resolves.not.toBeNull();
    await expect(
      findExternalAppBySlug(context, user, app.slug),
    ).resolves.toBeNull();
    await expect(
      listExternalApps(
        context,
        teamMember,
        listExternalAppsInputSchema.parse({}),
      ),
    ).resolves.toMatchObject({
      external_apps: [{ id: app.id, can_edit: true, is_published: false }],
    });
    await expect(findPublishedExternalApps(context, manager)).resolves.toEqual(
      [],
    );
  });

  test("nobody opens an app without an iframe", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp({ iframe: null });
    const manager = await createManager();

    await expect(findPublishedExternalApps(context, manager)).resolves.toEqual(
      [],
    );
    await expect(
      findExternalAppBySlug(context, manager, app.slug),
    ).resolves.toBeNull();
    await expect(
      findEditableExternalApp(context, manager, app.id),
    ).resolves.toMatchObject({ iframe: null, canManage: true });
  });

  test("a hidden role stays when a manager changes the roles", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp();
    const [hiddenRole, visibleRole] = await prisma.role.createManyAndReturn({
      data: [{ name: "Hidden" }, { name: "Visible" }],
    });
    await prisma.accessGrant.deleteMany();
    await createAccessGrants(toItem(app.id), [
      {
        grantee: { kind: AccessGranteeKind.Role, roleId: hiddenRole!.id },
        level: AccessLevel.View,
      },
    ]);
    const manager = await createManager([
      `otherRole;read;roleId=${visibleRole!.id}`,
    ]);

    await updateExternalAppVisibility(context, manager, {
      external_app_id: app.id,
      everyone: false,
      role_ids: [visibleRole!.id],
    });

    await expect(
      findEditableExternalApp(context, manager, app.id),
    ).resolves.toMatchObject({
      visibility: {
        isEveryone: false,
        roleIds: [visibleRole!.id],
        hiddenRoleCount: 1,
      },
    });
  });
});

describe("the team", () => {
  test("changes only the description and the image", async () => {
    const { context, auditEvents } = createTestApplicationContext();
    const app = await createApp();
    const teamMember = await createCitizenTestActor("team");
    await addTeamMember(app.id, teamMember.citizen!.id);
    const upload = await prisma.upload.create({
      data: {
        fileName: "screenshot.png",
        mimeType: "image/png",
        createdById: teamMember.citizen!.id,
      },
    });

    await updateExternalApp(
      context,
      teamMember,
      parseUpdate(app.id, { description: "Neu" }),
    );
    await assignExternalAppImage(context, teamMember, {
      external_app_id: app.id,
      upload_id: upload.id,
    });

    await expect(
      findEditableExternalApp(context, teamMember, app.id),
    ).resolves.toMatchObject({
      description: "Neu",
      image: { id: upload.id },
      canManage: false,
    });
    expect(auditEvents.map(({ type }) => type)).toEqual([
      AuditEventType.EXTERNAL_APP_UPDATED,
      AuditEventType.EXTERNAL_APP_UPDATED,
    ]);

    await assignExternalAppImage(context, teamMember, {
      external_app_id: app.id,
      upload_id: null,
    });
    await expect(
      findEditableExternalApp(context, teamMember, app.id),
    ).resolves.toMatchObject({ image: null });
    expect(auditEvents.at(-1)?.data).toMatchObject({
      previousExternalApp: { imageId: upload.id },
      newExternalApp: { imageId: null },
    });

    for (const fields of [
      { name: "Other" },
      { slug: "other" },
      { is_featured: true },
      { is_published: false },
      { iframe: null },
      { description: "Neuer", icon: ExternalAppIcon.Map },
    ])
      await expect(
        updateExternalApp(context, teamMember, parseUpdate(app.id, fields)),
      ).rejects.toEqual(
        new ForbiddenError(ExternalAppErrorMessage.OnlyDescriptionEditable),
      );

    await expect(
      updateExternalAppTeam(context, teamMember, {
        external_app_id: app.id,
        citizen_ids: [],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      deleteExternalApp(context, teamMember, { external_app_id: app.id }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  test("the administration has only the apps of the team member", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp();
    await createApp({ name: "Other" });
    const teamMember = await createCitizenTestActor("team");
    await addTeamMember(app.id, teamMember.citizen!.id);
    const user = await createCitizenTestActor("user");
    const manager = await createManager();
    const findNames = async (actor: typeof user) =>
      (await findEditableExternalApps(context, actor)).map(({ name }) => name);

    await expect(findNames(teamMember)).resolves.toEqual(["SC Payslip"]);
    await expect(findNames(user)).resolves.toEqual([]);
    await expect(findNames(manager)).resolves.toEqual(["Other", "SC Payslip"]);
    await expect(
      canUseExternalAppAdministration(context, teamMember),
    ).resolves.toBe(true);
    await expect(canUseExternalAppAdministration(context, user)).resolves.toBe(
      false,
    );
  });

  test("a user who only opens the app gets no settings and no change", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp();
    const draft = await createApp({ name: "Draft", is_published: false });
    const user = await createCitizenTestActor("user");

    await expect(
      listExternalApps(context, user, listExternalAppsInputSchema.parse({})),
    ).resolves.toMatchObject({
      external_apps: [
        { id: app.id, can_edit: false, can_manage: false, settings: null },
      ],
    });
    await expect(
      updateExternalApp(
        context,
        user,
        parseUpdate(app.id, { description: "Neu" }),
      ),
    ).rejects.toEqual(NOT_EDITABLE);
    await expect(
      updateExternalApp(
        context,
        user,
        parseUpdate(draft.id, { description: "Neu" }),
      ),
    ).rejects.toEqual(NOT_FOUND);
  });
});

describe("updateExternalApp", () => {
  test("a field that is not given stays, and no change writes no event", async () => {
    const { context, auditEvents } = createTestApplicationContext();
    const app = await createApp({
      description: "Text",
      iframe: {
        allow: "clipboard-write",
        token: {
          audience: "https://payslip.example.org",
          permission_resources: [],
        },
        pages: [START_PAGE],
      },
    });
    const manager = await createManager();

    await updateExternalApp(
      context,
      manager,
      parseUpdate(app.id, { name: app.name, is_published: true, iframe: {} }),
    );
    expect(auditEvents).toEqual([]);

    const updatedApp = await updateExternalApp(
      context,
      manager,
      parseUpdate(app.id, {
        iframe: { token: null, pages: [START_PAGE, CREATE_PAGE] },
      }),
    );
    expect(updatedApp).toMatchObject({
      description: "Text",
      settings: {
        iframe: {
          allow: "clipboard-write",
          token: null,
          pages: [{ slug: "" }, { slug: "new" }],
        },
      },
    });
    expect(auditEvents).toHaveLength(1);
  });

  test("turns the iframe off and on again", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp();
    const manager = await createManager();
    const update = (iframe: unknown) =>
      updateExternalApp(context, manager, parseUpdate(app.id, { iframe }));

    await expect(update(null)).resolves.toMatchObject({
      url: null,
      settings: { iframe: null },
    });
    await expect(prisma.externalAppIframePage.count()).resolves.toBe(0);
    await expect(update({ allow: "fullscreen" })).rejects.toEqual(
      new ValidationError(ExternalAppErrorMessage.PagesMissing),
    );
    await expect(update({ pages: [START_PAGE] })).resolves.toMatchObject({
      settings: { iframe: { allow: null, pages: [{ slug: "" }] } },
    });
  });

  test("a new slug moves the favorites", async () => {
    const { context } = createTestApplicationContext();
    const app = await createApp();
    const manager = await createManager();
    const user = await createCitizenTestActor("user");
    await prisma.favorite.createMany({
      data: [
        { citizenId: user.citizen!.id, appKey: toExternalAppKey(app.slug) },
        { citizenId: user.citizen!.id, appKey: toExternalAppKey("payslip") },
        { citizenId: manager.citizen!.id, appKey: toExternalAppKey("payslip") },
      ],
    });

    await updateExternalApp(
      context,
      manager,
      parseUpdate(app.id, { slug: "payslip" }),
    );

    await expect(
      prisma.favorite.findMany({ select: { citizenId: true, appKey: true } }),
    ).resolves.toEqual([
      { citizenId: user.citizen!.id, appKey: toExternalAppKey("payslip") },
    ]);
  });
});

describe("updateExternalAppAccess", () => {
  test("adds and removes a part of the access", async () => {
    const { context, auditEvents } = createTestApplicationContext();
    const app = await createApp();
    const manager = await createManager();
    const teamMember = await createCitizenTestActor("team");
    const change = (
      action: ExternalAppAccessAction,
      fields: Readonly<Record<string, unknown>>,
    ) =>
      updateExternalAppAccess(
        context,
        manager,
        updateExternalAppAccessInputSchema.parse({
          external_app_id: app.id,
          action,
          ...fields,
        }),
      );
    const teamGrant = {
      grantee: {
        kind: AccessGranteeKind.Citizen,
        citizenId: teamMember.citizen!.id,
      },
      level: AccessLevel.Edit,
    };

    await change(ExternalAppAccessAction.Add, {
      team_citizen_ids: [teamMember.citizen!.id],
    });
    await change(ExternalAppAccessAction.Remove, { everyone: true });
    await expect(findAccessGrants(toItem(app.id))).resolves.toEqual([
      teamGrant,
    ]);

    await change(ExternalAppAccessAction.Remove, { everyone: true });
    expect(auditEvents.map(({ type }) => type)).toEqual([
      AuditEventType.ACCESS_GRANTS_REPLACED,
      AuditEventType.ACCESS_GRANTS_REPLACED,
    ]);
  });
});

describe("deleteExternalApp", () => {
  test("deletes the app, its access and its favorites", async () => {
    const { context, auditEvents } = createTestApplicationContext();
    const app = await createApp();
    const manager = await createManager();
    await prisma.favorite.create({
      data: {
        citizenId: manager.citizen!.id,
        appKey: toExternalAppKey(app.slug),
      },
    });

    await deleteExternalApp(context, manager, { external_app_id: app.id });

    await expect(prisma.externalApp.count()).resolves.toBe(0);
    await expect(prisma.externalAppIframePage.count()).resolves.toBe(0);
    await expect(prisma.accessGrant.count()).resolves.toBe(0);
    await expect(prisma.favorite.count()).resolves.toBe(0);
    expect(auditEvents).toEqual([
      expect.objectContaining({
        type: AuditEventType.EXTERNAL_APP_DELETED,
        data: expect.objectContaining({
          externalAppId: app.id,
          grants: [
            expect.objectContaining({
              granteeKind: AccessGranteeKind.Everyone,
            }),
          ],
        }),
      }),
    ]);

    await expect(
      deleteExternalApp(context, manager, { external_app_id: app.id }),
    ).rejects.toEqual(NOT_FOUND);
  });
});
