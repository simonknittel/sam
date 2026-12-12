import { describe, expect, test } from "vitest";
import type { AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind, type AccessGrantee } from "./accessGrantee.js";
import {
  BRIEFING_PAGE_ACCESS,
  EVENT_ACCESS,
  TASK_ACCESS,
  WIKI_PAGE_ACCESS,
} from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";
import {
  NO_ACCESS,
  NO_EVENT_GROUP_MEMBERSHIPS,
  isAccessGrantee,
  resolveAccess,
  type AccessItem,
  type AccessViewer,
} from "./resolveAccess.js";

const OWNER_ID = "owner";

const item = (overrides: Partial<AccessItem> = {}): AccessItem => ({
  ownerId: OWNER_ID,
  grants: [],
  deletedAt: null,
  ...overrides,
});

const viewer = (overrides: Partial<AccessViewer> = {}): AccessViewer => ({
  citizenId: "viewer",
  roleIds: new Set(),
  hasOverridePermission: false,
  hasSharePermission: false,
  ...overrides,
});

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

describe("is access grantee", () => {
  test("matches the citizen, the roles and the event groups of the viewer", () => {
    const memberships = {
      isEventViewer: true,
      isEventParticipant: false,
      isEventManager: false,
      positionScopeIds: new Set(["wing"]),
    };
    const currentViewer = viewer({ roleIds: new Set(["member"]) });
    const grantees: AccessGrantee[] = [
      { kind: AccessGranteeKind.Citizen, citizenId: "viewer" },
      { kind: AccessGranteeKind.Citizen, citizenId: "other" },
      { kind: AccessGranteeKind.Role, roleId: "member" },
      { kind: AccessGranteeKind.Role, roleId: "officer" },
      { kind: AccessGranteeKind.Everyone },
      { kind: AccessGranteeKind.EventViewers },
      { kind: AccessGranteeKind.EventParticipants },
      { kind: AccessGranteeKind.EventManagers },
      { kind: AccessGranteeKind.Position, positionId: "wing" },
      { kind: AccessGranteeKind.Position, positionId: "squad" },
      { kind: AccessGranteeKind.Position, positionId: null },
    ];

    expect(
      grantees.map((grantee) =>
        isAccessGrantee(grantee, currentViewer, memberships),
      ),
    ).toEqual([
      true,
      false,
      true,
      false,
      true,
      true,
      false,
      false,
      true,
      false,
      false,
    ]);
  });

  test("a session without a citizen is never a citizen grantee", () => {
    expect(
      isAccessGrantee(
        { kind: AccessGranteeKind.Citizen, citizenId: "viewer" },
        viewer({ citizenId: null }),
        NO_EVENT_GROUP_MEMBERSHIPS,
      ),
    ).toBe(false);
  });
});

describe("resolve access", () => {
  test("the owner has Manage and transfers the owner; a manager does not transfer", () => {
    const managedItem = item({
      grants: [roleGrant("officer", AccessLevel.Manage)],
    });

    expect(
      resolveAccess({
        configuration: WIKI_PAGE_ACCESS,
        item: managedItem,
        viewer: viewer({ citizenId: OWNER_ID }),
      }),
    ).toEqual({
      level: AccessLevel.Manage,
      isOwner: true,
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
      canTransferOwner: true,
    });
    expect(
      resolveAccess({
        configuration: WIKI_PAGE_ACCESS,
        item: managedItem,
        viewer: viewer({ roleIds: new Set(["officer"]) }),
      }),
    ).toEqual({
      level: AccessLevel.Manage,
      isOwner: false,
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
      canTransferOwner: false,
    });
  });

  test("the override permission gives everything on a foreign item", () => {
    expect(
      resolveAccess({
        configuration: TASK_ACCESS,
        item: item(),
        viewer: viewer({ hasOverridePermission: true }),
      }),
    ).toEqual({
      level: AccessLevel.Manage,
      isOwner: false,
      canView: true,
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
      canTransferOwner: true,
    });
  });

  test("the highest level of the grants of the viewer wins", () => {
    expect(
      resolveAccess({
        configuration: WIKI_PAGE_ACCESS,
        item: item({
          grants: [
            roleGrant("member", AccessLevel.View),
            {
              grantee: { kind: AccessGranteeKind.Citizen, citizenId: "viewer" },
              level: AccessLevel.Edit,
            },
          ],
        }),
        viewer: viewer({ roleIds: new Set(["member"]) }),
      }),
    ).toMatchObject({
      level: AccessLevel.Edit,
      canView: true,
      canEdit: true,
      canManage: false,
      canChangeAccess: false,
    });
  });

  test("an everyone grant makes an event visible to all, but editable by nobody", () => {
    expect(
      resolveAccess({
        configuration: EVENT_ACCESS,
        item: item({
          grants: [
            {
              grantee: { kind: AccessGranteeKind.Everyone },
              level: AccessLevel.View,
            },
          ],
        }),
        viewer: viewer(),
      }),
    ).toMatchObject({ canView: true, canEdit: false, canManage: false });
  });

  test("a grant that the kind does not allow gives nothing", () => {
    expect(
      resolveAccess({
        configuration: EVENT_ACCESS,
        item: item({ grants: [roleGrant("member", AccessLevel.Edit)] }),
        viewer: viewer({ roleIds: new Set(["member"]) }),
      }),
    ).toEqual(NO_ACCESS);
    expect(
      resolveAccess({
        configuration: TASK_ACCESS,
        item: item({
          grants: [
            {
              grantee: { kind: AccessGranteeKind.EventManagers },
              level: AccessLevel.Manage,
            },
          ],
        }),
        viewer: viewer(),
        memberships: { ...NO_EVENT_GROUP_MEMBERSHIPS, isEventManager: true },
      }),
    ).toEqual(NO_ACCESS);
  });

  test("the event groups come from the memberships of the viewer", () => {
    const briefingPage = item({
      ownerId: null,
      grants: [
        {
          grantee: { kind: AccessGranteeKind.EventParticipants },
          level: AccessLevel.Edit,
        },
      ],
    });

    expect(
      resolveAccess({
        configuration: BRIEFING_PAGE_ACCESS,
        item: briefingPage,
        viewer: viewer(),
        memberships: {
          ...NO_EVENT_GROUP_MEMBERSHIPS,
          isEventParticipant: true,
        },
      }),
    ).toMatchObject({ canView: true, canEdit: true, canManage: false });
    expect(
      resolveAccess({
        configuration: BRIEFING_PAGE_ACCESS,
        item: briefingPage,
        viewer: viewer(),
      }),
    ).toEqual(NO_ACCESS);
  });

  test("a task manager does everything the owner does, except the transfer", () => {
    expect(
      resolveAccess({
        configuration: TASK_ACCESS,
        item: item({
          grants: [
            {
              grantee: { kind: AccessGranteeKind.Citizen, citizenId: "viewer" },
              level: AccessLevel.Manage,
            },
          ],
        }),
        viewer: viewer(),
      }),
    ).toMatchObject({
      canEdit: true,
      canManage: true,
      canChangeAccess: true,
      canTransferOwner: false,
    });
  });

  test("a deleted event gives nothing, also not to the owner and the override holders", () => {
    const deletedEvent = item({
      deletedAt: new Date(),
      grants: [
        {
          grantee: { kind: AccessGranteeKind.Everyone },
          level: AccessLevel.View,
        },
      ],
    });

    for (const currentViewer of [
      viewer(),
      viewer({ citizenId: OWNER_ID }),
      viewer({ hasOverridePermission: true }),
    ])
      expect(
        resolveAccess({
          configuration: EVENT_ACCESS,
          item: deletedEvent,
          viewer: currentViewer,
        }),
      ).toEqual(NO_ACCESS);
  });

  test("a deleted wiki page keeps its access for the trash", () => {
    expect(
      resolveAccess({
        configuration: WIKI_PAGE_ACCESS,
        item: item({
          deletedAt: new Date(),
          grants: [roleGrant("member", AccessLevel.Edit)],
        }),
        viewer: viewer({ roleIds: new Set(["member"]) }),
      }),
    ).toMatchObject({ canView: true, canEdit: true });
  });
});
