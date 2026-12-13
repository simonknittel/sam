import { prisma } from "@sam-monorepo/database";
import {
  EventSource,
  WikiPageEditability,
  WikiPageNamespace,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  AuditEventType,
  BriefingAudienceKind,
  toAuditAccessGrants,
  WikiPageOwnerMode,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  accessOwnerData,
  briefingPageAccessData,
  createAccessGrants,
  eventAccessData,
  findAccessGrants,
  findAccessOwnerId,
} from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { AccessErrorMessage } from "../access/accessErrors.js";
import type { Actor } from "../actor.js";
import { ConflictError, ForbiddenError } from "../errors.js";
import {
  updateEventWikiPagePermissions,
  type UpdateEventWikiPagePermissionsInput,
} from "./updateEventWikiPagePermissions.js";
import {
  updateWikiPagePermissions,
  type UpdateWikiPagePermissionsInput,
} from "./updateWikiPagePermissions.js";
import { buildWikiContext } from "./wikiContext.js";
import {
  WikiCitizensCannotReadParentError,
  WikiErrorMessage,
} from "./wikiErrors.js";
import {
  runWikiPagePermissionsWrite,
  type WikiPagePermissionsWrite,
} from "./wikiPagePermissionsWrite.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

beforeEach(async () => {
  await truncateAllTables();
});

const createCitizen = (handle: string, deletedAt: Date | null = null) =>
  prisma.citizen.create({
    data: { handle, deletedAt },
    select: { id: true, handle: true },
  });

const actorOf = (
  citizen: { readonly id: string; readonly handle: string | null },
  permissionStrings: readonly string[] = [],
  roleIds: readonly string[] = [],
): Actor =>
  createTestActor({
    userId: `user-${citizen.id}`,
    citizen,
    permissionStrings,
    roleIds,
  });

const findGrants = (pageId: string) =>
  findAccessGrants({ kind: AccessItemKind.WikiPage, id: pageId });

const findOwnerId = (pageId: string) =>
  findAccessOwnerId({ kind: AccessItemKind.WikiPage, id: pageId });

const createWikiPage = async (data: {
  readonly title: string;
  readonly parentId?: string;
  readonly ownerId?: string;
  readonly grants?: readonly AccessGrant[];
}) => {
  const page = await prisma.wikiPage.create({
    data: {
      title: data.title,
      slug: data.title.toLowerCase(),
      parentId: data.parentId,
      ...accessOwnerData(AccessItemKind.WikiPage, data.ownerId ?? null),
      visibility: data.parentId
        ? WikiPageVisibility.INHERIT
        : WikiPageVisibility.RESTRICTED,
      editability: data.parentId
        ? WikiPageEditability.INHERIT
        : WikiPageEditability.RESTRICTED,
    },
    select: { id: true },
  });
  await createAccessGrants(
    { kind: AccessItemKind.WikiPage, id: page.id },
    data.grants ?? [],
  );

  return page;
};

/** The dialog of a restricted top-level page without changes */
const dialogInput = (
  pageId: string,
  overrides: Partial<UpdateWikiPagePermissionsInput> = {},
): UpdateWikiPagePermissionsInput => ({
  page_id: pageId,
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
  image_uploadability: WikiPageUploadability.RESTRICTED,
  attachment_uploadability: WikiPageUploadability.RESTRICTED,
  read_role_ids: [],
  edit_role_ids: [],
  admin_role_ids: [],
  read_citizen_ids: [],
  edit_citizen_ids: [],
  admin_citizen_ids: [],
  cascade_visibility: false,
  cascade_editability: false,
  cascade_admin_roles: false,
  cascade_image_uploadability: false,
  cascade_attachment_uploadability: false,
  cascade_owner: false,
  ...overrides,
});

describe("updateWikiPagePermissions", () => {
  test("a page manager gives a citizen Edit on a restricted page, who can then edit it, but cannot transfer the owner", async () => {
    const [owner, manager, editor] = await Promise.all([
      createCitizen("owner"),
      createCitizen("manager"),
      createCitizen("editor"),
    ]);
    const managerRole = await prisma.role.create({ data: { name: "Leitung" } });
    const managerGrant: AccessGrant = {
      grantee: { kind: AccessGranteeKind.Role, roleId: managerRole.id },
      level: AccessLevel.Manage,
    };
    const page = await createWikiPage({
      title: "Einsatzplan",
      ownerId: owner.id,
      grants: [managerGrant],
    });
    const actor = actorOf(manager, [], [managerRole.id]);
    const { context, auditEvents } = createTestApplicationContext();

    await updateWikiPagePermissions(
      context,
      actor,
      dialogInput(page.id, {
        admin_role_ids: [managerRole.id],
        edit_citizen_ids: [editor.id],
      }),
    );

    const editorGrant: AccessGrant = {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: editor.id },
      level: AccessLevel.Edit,
    };
    expect(await findGrants(page.id)).toEqual(
      expect.arrayContaining([managerGrant, editorGrant]),
    );
    expect(await findGrants(page.id)).toHaveLength(2);
    expect(await findOwnerId(page.id)).toBe(owner.id);
    expect(auditEvents).toEqual([
      {
        type: AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2,
        data: {
          pageId: page.id,
          visibility: WikiPageVisibility.RESTRICTED,
          editability: WikiPageEditability.RESTRICTED,
          imageUploadability: WikiPageUploadability.RESTRICTED,
          attachmentUploadability: WikiPageUploadability.RESTRICTED,
          grants: expect.arrayContaining(
            toAuditAccessGrants([managerGrant, editorGrant]),
          ),
          cascaded: false,
        },
        createdById: actor.userId,
      },
    ]);

    const editorContext = await buildWikiContext(context, actorOf(editor));
    expect(editorContext.permissions.get(page.id)).toMatchObject({
      canRead: true,
      canEdit: true,
      canAdmin: false,
    });

    await expect(
      updateWikiPagePermissions(
        context,
        actor,
        dialogInput(page.id, {
          admin_role_ids: [managerRole.id],
          edit_citizen_ids: [editor.id],
          owner_mode: WikiPageOwnerMode.Explicit,
          new_owner_id: manager.id,
        }),
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  test("the owner gives a page to a citizen with own grants, who keeps no own citizen grant on it", async () => {
    const [owner, editor] = await Promise.all([
      createCitizen("owner"),
      createCitizen("editor"),
    ]);
    const readerRole = await prisma.role.create({ data: { name: "Leser" } });
    const readerGrant: AccessGrant = {
      grantee: { kind: AccessGranteeKind.Role, roleId: readerRole.id },
      level: AccessLevel.View,
    };
    const page = await createWikiPage({
      title: "Einsatzplan",
      ownerId: owner.id,
      grants: [
        readerGrant,
        {
          grantee: { kind: AccessGranteeKind.Citizen, citizenId: editor.id },
          level: AccessLevel.Edit,
        },
      ],
    });
    const actor = actorOf(owner);
    const { context, auditEvents } = createTestApplicationContext();

    await updateWikiPagePermissions(
      context,
      actor,
      dialogInput(page.id, {
        read_role_ids: [readerRole.id],
        edit_citizen_ids: [editor.id],
        admin_citizen_ids: [editor.id],
        owner_mode: WikiPageOwnerMode.Explicit,
        new_owner_id: editor.id,
      }),
    );

    expect(await findGrants(page.id)).toEqual([readerGrant]);
    expect(await findOwnerId(page.id)).toBe(editor.id);
    /** The old owner column of the transition */
    expect(
      await prisma.wikiPage.findUniqueOrThrow({
        where: { id: page.id },
        select: { ownerId: true },
      }),
    ).toEqual({ ownerId: editor.id });
    expect(auditEvents).toEqual([
      {
        type: AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2,
        data: expect.objectContaining({
          pageId: page.id,
          grants: toAuditAccessGrants([readerGrant]),
        }),
        createdById: actor.userId,
      },
      {
        type: AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED,
        data: {
          pageId: page.id,
          previousOwnerId: owner.id,
          newOwnerId: editor.id,
          cascaded: false,
        },
        createdById: actor.userId,
      },
    ]);

    const editorContext = await buildWikiContext(context, actorOf(editor));
    expect(editorContext.permissions.get(page.id)).toMatchObject({
      canAdmin: true,
      canTransferOwner: true,
    });
  });

  test("a save that loaded the owner before a transfer fails as a conflict and writes nothing", async () => {
    const [owner, editor] = await Promise.all([
      createCitizen("owner"),
      createCitizen("editor"),
    ]);
    const editorGrant: AccessGrant = {
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: editor.id },
      level: AccessLevel.Edit,
    };
    const page = await createWikiPage({
      title: "Einsatzplan",
      ownerId: owner.id,
      grants: [editorGrant],
    });
    const { context } = createTestApplicationContext();
    /** The write of a dialog that loaded the page before the transfer */
    const staleWrite: WikiPagePermissionsWrite = {
      input: dialogInput(page.id, { edit_citizen_ids: [editor.id] }),
      pageId: page.id,
      visibility: WikiPageVisibility.RESTRICTED,
      previousOwnerId: owner.id,
      newOwnerId: owner.id,
      descendantIds: [],
      allDescendantIds: [],
      ownerCascade: new Map(),
      grantsPlan: {
        pageId: page.id,
        pageGrants: [editorGrant],
        cascades: { visibility: false, editability: false, admin: false },
        cascadedEditabilities: new Map(),
        prunedRoleIds: new Map(),
      },
      prunes: [],
    };

    await updateWikiPagePermissions(
      context,
      actorOf(owner),
      dialogInput(page.id, {
        owner_mode: WikiPageOwnerMode.Explicit,
        new_owner_id: editor.id,
      }),
    );

    await expect(
      runWikiPagePermissionsWrite(context, staleWrite, owner.id),
    ).rejects.toThrow(new ConflictError(AccessErrorMessage.OwnerChanged));
    expect(await findOwnerId(page.id)).toBe(editor.id);
    expect(await findGrants(page.id)).toEqual([]);
  });

  test("the owner makes a top-level page public, and a child page can neither be public nor get a deleted citizen", async () => {
    const owner = await createCitizen("owner");
    const deletedCitizen = await createCitizen("deleted", TEST_NOW);
    const page = await createWikiPage({
      title: "Handbuch",
      ownerId: owner.id,
    });
    const child = await createWikiPage({
      title: "Kapitel",
      parentId: page.id,
    });
    const actor = actorOf(owner);
    const { context } = createTestApplicationContext();

    await updateWikiPagePermissions(
      context,
      actor,
      dialogInput(page.id, {
        visibility: WikiPageVisibility.PUBLIC,
        owner_mode: WikiPageOwnerMode.Explicit,
        new_owner_id: owner.id,
      }),
    );
    expect(
      await prisma.wikiPage.findUniqueOrThrow({
        where: { id: page.id },
        select: { visibility: true },
      }),
    ).toEqual({ visibility: WikiPageVisibility.PUBLIC });
    expect(await findOwnerId(page.id)).toBe(owner.id);
    expect(await findGrants(page.id)).toEqual([]);

    const childInput = {
      visibility: WikiPageVisibility.INHERIT,
      editability: WikiPageEditability.INHERIT,
      image_uploadability: WikiPageUploadability.INHERIT,
      attachment_uploadability: WikiPageUploadability.INHERIT,
    };
    await expect(
      updateWikiPagePermissions(
        context,
        actor,
        dialogInput(child.id, {
          ...childInput,
          visibility: WikiPageVisibility.PUBLIC,
        }),
      ),
    ).rejects.toThrow(WikiErrorMessage.PublicOnlyOnTopLevelPage);
    await expect(
      updateWikiPagePermissions(
        context,
        actor,
        dialogInput(child.id, {
          ...childInput,
          admin_citizen_ids: [deletedCitizen.id],
        }),
      ),
    ).rejects.toThrow(AccessErrorMessage.UnknownCitizen);
  });

  test("a child page refuses a citizen who cannot read the parent page and names the citizen", async () => {
    const [owner, outsider] = await Promise.all([
      createCitizen("owner"),
      createCitizen("outsider"),
    ]);
    const page = await createWikiPage({ title: "Handbuch", ownerId: owner.id });
    const child = await createWikiPage({
      title: "Kapitel",
      parentId: page.id,
    });
    const { context } = createTestApplicationContext();

    const error = await updateWikiPagePermissions(
      context,
      actorOf(owner),
      dialogInput(child.id, {
        visibility: WikiPageVisibility.INHERIT,
        editability: WikiPageEditability.INHERIT,
        image_uploadability: WikiPageUploadability.INHERIT,
        attachment_uploadability: WikiPageUploadability.INHERIT,
        read_citizen_ids: [outsider.id],
      }),
    ).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(WikiCitizensCannotReadParentError);
    expect((error as WikiCitizensCannotReadParentError).handles).toEqual([
      "outsider",
    ]);
  });

  test("a cascade lowers the grants of its tier on the descendants and removes a grant below View", async () => {
    const [owner, editor] = await Promise.all([
      createCitizen("owner"),
      createCitizen("editor"),
    ]);
    const [managerRole, readerRole] = await Promise.all([
      prisma.role.create({ data: { name: "Leitung" } }),
      prisma.role.create({ data: { name: "Mitglied" } }),
    ]);
    const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
      grantee: { kind: AccessGranteeKind.Role, roleId },
      level,
    });
    const editorGrant = (level: AccessLevel): AccessGrant => ({
      grantee: { kind: AccessGranteeKind.Citizen, citizenId: editor.id },
      level,
    });
    const page = await createWikiPage({
      title: "Handbuch",
      ownerId: owner.id,
      grants: [
        roleGrant(managerRole.id, AccessLevel.View),
        roleGrant(readerRole.id, AccessLevel.View),
        editorGrant(AccessLevel.View),
      ],
    });
    const child = await createWikiPage({
      title: "Kapitel",
      parentId: page.id,
      grants: [
        roleGrant(managerRole.id, AccessLevel.Manage),
        roleGrant(readerRole.id, AccessLevel.View),
        editorGrant(AccessLevel.Edit),
      ],
    });
    await prisma.wikiPage.update({
      where: { id: child.id },
      data: {
        visibility: WikiPageVisibility.RESTRICTED,
        editability: WikiPageEditability.RESTRICTED,
      },
    });
    const { context } = createTestApplicationContext();
    const input = dialogInput(page.id, {
      read_role_ids: [managerRole.id, readerRole.id],
      read_citizen_ids: [editor.id],
    });

    await updateWikiPagePermissions(context, actorOf(owner), {
      ...input,
      cascade_admin_roles: true,
    });
    expect(await findGrants(child.id)).toEqual(
      expect.arrayContaining([
        roleGrant(managerRole.id, AccessLevel.Edit),
        roleGrant(readerRole.id, AccessLevel.View),
        editorGrant(AccessLevel.Edit),
      ]),
    );

    await updateWikiPagePermissions(context, actorOf(owner), {
      ...input,
      cascade_editability: true,
    });
    expect(await findGrants(child.id)).toEqual(
      expect.arrayContaining([
        roleGrant(managerRole.id, AccessLevel.View),
        roleGrant(readerRole.id, AccessLevel.View),
        editorGrant(AccessLevel.View),
      ]),
    );
    expect(await findGrants(child.id)).toHaveLength(3);

    await updateWikiPagePermissions(context, actorOf(owner), {
      ...input,
      cascade_visibility: true,
    });
    expect(await findGrants(child.id)).toEqual([]);
  });
});

describe("updateEventWikiPagePermissions", () => {
  test("the audiences of the dialog become the settings and the grants of the event groups", async () => {
    const owner = await createCitizen("owner");
    const event = await prisma.event.create({
      data: {
        source: EventSource.APP,
        name: "Einsatz",
        startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
        ...eventAccessData({ ownerId: owner.id }),
      },
      select: { id: true },
    });
    const position = await prisma.eventPosition.create({
      data: { eventId: event.id, name: "Marine" },
      select: { id: true },
    });
    const rootPage = await prisma.wikiPage.create({
      data: {
        namespace: WikiPageNamespace.EVENT,
        eventId: event.id,
        title: "BRIEFING",
        slug: "briefing",
        imageUploadability: WikiPageUploadability.RESTRICTED,
        attachmentUploadability: WikiPageUploadability.RESTRICTED,
        ...briefingPageAccessData(
          BriefingAudienceKind.All,
          BriefingAudienceKind.Managers,
        ),
      },
      select: { id: true },
    });
    const page = await prisma.wikiPage.create({
      data: {
        namespace: WikiPageNamespace.EVENT,
        eventId: event.id,
        parentId: rootPage.id,
        title: "Ablauf",
        slug: "ablauf",
      },
      select: { id: true },
    });
    const actor = actorOf(owner, ["event;read"]);
    const { context, auditEvents } = createTestApplicationContext();
    const input: UpdateEventWikiPagePermissionsInput = {
      page_id: page.id,
      view_audience: BriefingAudienceKind.Position,
      view_position_id: position.id,
      edit_audience: BriefingAudienceKind.Position,
      image_uploadability: WikiPageUploadability.EDITORS,
      attachment_uploadability: WikiPageUploadability.INHERIT,
    };

    await updateEventWikiPagePermissions(context, actor, input);

    expect(
      await prisma.wikiPage.findUniqueOrThrow({
        where: { id: page.id },
        select: { visibility: true, editability: true },
      }),
    ).toEqual({
      visibility: WikiPageVisibility.RESTRICTED,
      editability: WikiPageEditability.RESTRICTED,
    });
    expect(await findGrants(page.id)).toEqual([
      {
        grantee: { kind: AccessGranteeKind.Position, positionId: position.id },
        level: AccessLevel.Edit,
      },
    ]);
    expect(auditEvents).toEqual([
      {
        type: AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED_V2,
        data: {
          pageId: page.id,
          eventId: event.id,
          viewAudience: BriefingAudienceKind.Position,
          viewPositionId: position.id,
          editAudience: BriefingAudienceKind.Position,
          editPositionId: position.id,
          imageUploadability: WikiPageUploadability.EDITORS,
          attachmentUploadability: WikiPageUploadability.INHERIT,
        },
        createdById: actor.userId,
      },
    ]);

    /** Editing stays inside viewing */
    await expect(
      updateEventWikiPagePermissions(context, actor, {
        ...input,
        view_audience: BriefingAudienceKind.Participants,
        edit_audience: BriefingAudienceKind.All,
      }),
    ).rejects.toThrow(WikiErrorMessage.EditScopeWiderThanReadScope);
  });
});
