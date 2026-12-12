import {
  EventTemplateAccessType,
  EventVisibility,
  WikiPageAccessType,
  WikiPageEditability,
  WikiPageEventScope,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { describe, expect, test } from "vitest";
import { resolveEventTemplatePermissions } from "../permissions/resolveEventTemplatePermissions.js";
import {
  resolveEventWikiPagePermissions,
  type EventWikiPagePermissionSource,
  type EventWikiViewer,
} from "../permissions/resolveEventWikiPagePermissions.js";
import {
  resolveWikiPagePermissions,
  type WikiPagePermissionSource,
  type WikiPageViewer,
} from "../permissions/resolveWikiPagePermissions.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import { EVENT_TEMPLATE_ACCESS } from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";
import { resolveBriefingPageAccess } from "./briefingPageAccess.js";
import { resolveAccess } from "./resolveAccess.js";
import {
  getMigratedEventOwnerId,
  mapEventManagersToGrants,
  mapEventTemplateRoleAccessToGrants,
  mapEventVisibilityToGrants,
  mapEventWikiScopesToFields,
  mapWikiPageAccessToFields,
} from "./storedAccessMapping.js";
import { resolveWikiPageAccess } from "./wikiPageAccess.js";

/**
 * The stored shapes of today give the same access through the grants as
 * through the resolvers of today. The fixtures combine the settings and rows
 * of a page and its child, also the combinations that the dialogs do not
 * save.
 */

const ROLE_ID = "role-a";

const getSubsets = <Item>(items: readonly Item[]): Item[][] =>
  items.reduce<Item[][]>(
    (subsets, item) => [
      ...subsets,
      ...subsets.map((subset) => [...subset, item]),
    ],
    [[]],
  );

describe("event template mapping", () => {
  test("READ becomes View and EDIT becomes Edit, one grant for each role", () => {
    expect(
      mapEventTemplateRoleAccessToGrants([
        { roleId: "member", type: EventTemplateAccessType.READ },
        { roleId: "officer", type: EventTemplateAccessType.READ },
        { roleId: "officer", type: EventTemplateAccessType.EDIT },
      ]),
    ).toEqual([
      {
        grantee: { kind: AccessGranteeKind.Role, roleId: "member" },
        level: AccessLevel.View,
      },
      {
        grantee: { kind: AccessGranteeKind.Role, roleId: "officer" },
        level: AccessLevel.Edit,
      },
    ]);
  });

  test("gives the access of today", () => {
    const templates = getSubsets([
      EventTemplateAccessType.READ,
      EventTemplateAccessType.EDIT,
    ]).flatMap((types) =>
      [null, new Date()].map((deletedAt) => ({
        id: "template",
        ownedById: "owner",
        deletedAt,
        roleAccess: types.map((type) => ({ roleId: ROLE_ID, type })),
      })),
    );
    const viewers = [
      { citizenId: "owner", hasEventManage: false, hasShare: false },
      { citizenId: "owner", hasEventManage: false, hasShare: true },
      { citizenId: "other", hasEventManage: false, hasShare: true },
      { citizenId: null, hasEventManage: true, hasShare: false },
    ].flatMap((viewer) =>
      [new Set<string>(), new Set([ROLE_ID])].map((roleIds) => ({
        ...viewer,
        roleIds,
      })),
    );

    for (const template of templates)
      for (const viewer of viewers) {
        const today = resolveEventTemplatePermissions([template], {
          citizenId: viewer.citizenId,
          roleIds: viewer.roleIds,
          hasEventManage: viewer.hasEventManage,
          hasTemplateShareManage: viewer.hasShare,
        }).get(template.id);
        const capabilities = resolveAccess({
          configuration: EVENT_TEMPLATE_ACCESS,
          item: {
            ownerId: template.ownedById,
            deletedAt: template.deletedAt,
            grants: mapEventTemplateRoleAccessToGrants(template.roleAccess),
          },
          viewer: {
            citizenId: viewer.citizenId,
            roleIds: viewer.roleIds,
            hasOverridePermission: viewer.hasEventManage,
            hasSharePermission: viewer.hasShare,
          },
        });

        expect({
          canRead: capabilities.canView,
          canEdit: capabilities.canEdit,
          canManage: capabilities.canManage,
          canManageShares: capabilities.canChangeAccess,
        }).toEqual(today);
      }
  });
});

describe("wiki page mapping", () => {
  test("PUBLIC becomes an everyone grant and an EDIT row without effect gives no grant", () => {
    expect(
      mapWikiPageAccessToFields({
        visibility: WikiPageVisibility.PUBLIC,
        editability: WikiPageEditability.INHERIT,
        roleAccess: [
          { roleId: "member", type: WikiPageAccessType.EDIT },
          { roleId: "officer", type: WikiPageAccessType.READ },
          { roleId: "officer", type: WikiPageAccessType.ADMIN },
        ],
      }),
    ).toEqual({
      visibility: WikiPageVisibility.RESTRICTED,
      editability: WikiPageEditability.INHERIT,
      grants: [
        {
          grantee: { kind: AccessGranteeKind.Everyone },
          level: AccessLevel.View,
        },
        {
          grantee: { kind: AccessGranteeKind.Role, roleId: "officer" },
          level: AccessLevel.Manage,
        },
      ],
    });
  });

  test("gives the access of today", () => {
    const settings = Object.values(WikiPageVisibility).flatMap((visibility) =>
      Object.values(WikiPageEditability).flatMap((editability) =>
        getSubsets(Object.values(WikiPageAccessType)).map((types) => ({
          visibility,
          editability,
          roleAccess: types.map((type) => ({ roleId: ROLE_ID, type })),
        })),
      ),
    );
    const trees = settings.flatMap(
      (rootSettings): WikiPagePermissionSource[][] =>
        settings.map((childSettings) => [
          {
            id: "root",
            parentId: null,
            ownerId: "owner",
            imageUploadability: WikiPageUploadability.EDITORS,
            attachmentUploadability: WikiPageUploadability.RESTRICTED,
            ...rootSettings,
          },
          {
            id: "child",
            parentId: "root",
            ownerId: null,
            imageUploadability: WikiPageUploadability.INHERIT,
            attachmentUploadability: WikiPageUploadability.EDITORS,
            ...childSettings,
          },
        ]),
    );
    const viewers: WikiPageViewer[] = [
      { citizenId: "stranger", roleIds: new Set(), hasWikiManage: false },
      {
        citizenId: "member",
        roleIds: new Set([ROLE_ID]),
        hasWikiManage: false,
      },
      { citizenId: "owner", roleIds: new Set(), hasWikiManage: false },
      { citizenId: null, roleIds: new Set(), hasWikiManage: true },
    ];

    for (const pages of trees)
      for (const viewer of viewers) {
        const today = resolveWikiPagePermissions(pages, viewer);
        const migrated = resolveWikiPageAccess(
          pages.map((page) => ({
            ...page,
            ...mapWikiPageAccessToFields(page),
          })),
          {
            citizenId: viewer.citizenId,
            roleIds: viewer.roleIds,
            hasOverridePermission: viewer.hasWikiManage,
          },
        );

        for (const page of pages) {
          const {
            canChangeAccess: _canChangeAccess,
            canTransferOwner: _canTransferOwner,
            ...migratedPermissions
          } = migrated.get(page.id) ?? {};

          expect(migratedPermissions).toEqual(today.get(page.id));
        }
      }
  });
});

describe("briefing mapping", () => {
  test("the scopes become the settings and the grants of the event groups", () => {
    expect(
      mapEventWikiScopesToFields({
        eventReadScope: WikiPageEventScope.ALL,
        eventReadScopePositionId: null,
        eventEditScope: WikiPageEventScope.POSITION,
        eventEditScopePositionId: "wing",
      }),
    ).toEqual({
      visibility: WikiPageVisibility.RESTRICTED,
      editability: WikiPageEditability.RESTRICTED,
      grants: [
        {
          grantee: { kind: AccessGranteeKind.EventViewers },
          level: AccessLevel.View,
        },
        {
          grantee: { kind: AccessGranteeKind.Position, positionId: "wing" },
          level: AccessLevel.Edit,
        },
      ],
    });
  });

  test("gives the access of today", () => {
    const scopes = [
      { scope: WikiPageEventScope.INHERIT, positionId: null },
      { scope: WikiPageEventScope.MANAGERS, positionId: null },
      { scope: WikiPageEventScope.PARTICIPANTS, positionId: null },
      { scope: WikiPageEventScope.POSITION, positionId: "wing" },
      { scope: WikiPageEventScope.POSITION, positionId: null },
      { scope: WikiPageEventScope.ALL, positionId: null },
    ];
    const settings = scopes.flatMap((read) =>
      scopes.map((edit) => ({
        eventReadScope: read.scope,
        eventReadScopePositionId: read.positionId,
        eventEditScope: edit.scope,
        eventEditScopePositionId: edit.positionId,
      })),
    );
    const trees = settings.flatMap(
      (rootSettings): EventWikiPagePermissionSource[][] =>
        settings.map((childSettings) => [
          {
            id: "root",
            parentId: null,
            imageUploadability: WikiPageUploadability.RESTRICTED,
            attachmentUploadability: WikiPageUploadability.EDITORS,
            ...rootSettings,
          },
          {
            id: "child",
            parentId: "root",
            imageUploadability: WikiPageUploadability.EDITORS,
            attachmentUploadability: WikiPageUploadability.INHERIT,
            ...childSettings,
          },
        ]),
    );
    const viewers: EventWikiViewer[] = [
      {
        isParticipant: false,
        isEventManager: false,
        positionScopeIds: new Set(),
      },
      {
        isParticipant: true,
        isEventManager: false,
        positionScopeIds: new Set(),
      },
      {
        isParticipant: true,
        isEventManager: false,
        positionScopeIds: new Set(["squad", "wing", "fleet"]),
      },
      {
        isParticipant: false,
        isEventManager: true,
        positionScopeIds: new Set(),
      },
    ];
    const optionSets = [false, true].flatMap((frozen) =>
      [false, true].map((participationEnabled) => ({
        frozen,
        participationEnabled,
      })),
    );

    for (const pages of trees)
      for (const viewer of viewers)
        for (const options of optionSets) {
          const today = resolveEventWikiPagePermissions(pages, viewer, options);
          const migrated = resolveBriefingPageAccess(
            pages.map((page) => ({
              ...page,
              ...mapEventWikiScopesToFields(page),
            })),
            {
              citizenId: "viewer",
              roleIds: new Set(),
              hasOverridePermission: false,
            },
            {
              isEventViewer: true,
              isEventParticipant: viewer.isParticipant,
              isEventManager: viewer.isEventManager,
              positionScopeIds: viewer.positionScopeIds,
            },
            options,
          );

          for (const page of pages) {
            const {
              canChangeAccess: _canChangeAccess,
              ...migratedPermissions
            } = migrated.get(page.id) ?? {};

            expect(migratedPermissions).toEqual(today.get(page.id));
          }
        }
  });
});

describe("event mapping", () => {
  test("PUBLIC becomes an everyone grant, the roles View grants and the managers Manage grants", () => {
    expect(
      mapEventVisibilityToGrants(EventVisibility.PUBLIC, ["member"]),
    ).toEqual([
      {
        grantee: { kind: AccessGranteeKind.Everyone },
        level: AccessLevel.View,
      },
      {
        grantee: { kind: AccessGranteeKind.Role, roleId: "member" },
        level: AccessLevel.View,
      },
    ]);
    expect(mapEventVisibilityToGrants(EventVisibility.RESTRICTED, [])).toEqual(
      [],
    );
    expect(mapEventManagersToGrants(["citizen", "citizen"])).toEqual([
      {
        grantee: { kind: AccessGranteeKind.Citizen, citizenId: "citizen" },
        level: AccessLevel.Manage,
      },
    ]);
  });

  test("the owner is the creator, else the citizen of the Discord creator", () => {
    const citizenIdsByDiscordId = new Map([["discord-user", "citizen"]]);

    expect(
      getMigratedEventOwnerId(
        { createdById: "creator", discordCreatorId: "discord-user" },
        citizenIdsByDiscordId,
      ),
    ).toBe("creator");
    expect(
      getMigratedEventOwnerId(
        { createdById: null, discordCreatorId: "discord-user" },
        citizenIdsByDiscordId,
      ),
    ).toBe("citizen");
    expect(
      getMigratedEventOwnerId(
        { createdById: null, discordCreatorId: "unknown" },
        citizenIdsByDiscordId,
      ),
    ).toBeNull();
  });
});
