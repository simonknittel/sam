import { describe, expect, test } from "vitest";
import type { AccessGrant } from "../access/accessGrant.js";
import { AccessGranteeKind } from "../access/accessGrantee.js";
import { EVENT_ACCESS } from "../access/accessItemKind.js";
import { AccessLevel } from "../access/accessLevel.js";
import {
  NO_EVENT_GROUP_MEMBERSHIPS,
  resolveAccess,
} from "../access/resolveAccess.js";
import {
  EventMembershipSet,
  collectPositionScopeIdsForCitizen,
  getEventGroupMemberships,
  isInEventMembershipSet,
  type EventMembershipSource,
  type EventMembershipViewer,
} from "./eventMembership.js";

const OWNER_ID = "owner";

const event = (
  overrides: Partial<EventMembershipSource> = {},
): EventMembershipSource => ({
  ownerId: OWNER_ID,
  grants: [],
  deletedAt: null,
  ...overrides,
});

const viewer = (
  overrides: Partial<EventMembershipViewer> = {},
): EventMembershipViewer => ({
  citizenId: "viewer",
  roleIds: new Set(),
  hasEventManage: false,
  isActiveParticipant: false,
  positionScopeIds: new Set(),
  ...overrides,
});

const WITH_EVENT_MANAGE = { includeEventManagePermission: true };
const WITHOUT_EVENT_MANAGE = { includeEventManagePermission: false };

const PUBLIC_GRANT: AccessGrant = {
  grantee: { kind: AccessGranteeKind.Everyone },
  level: AccessLevel.View,
};
const MEMBER_VIEW_GRANT: AccessGrant = {
  grantee: { kind: AccessGranteeKind.Role, roleId: "member" },
  level: AccessLevel.View,
};
const OFFICER_MANAGE_GRANT: AccessGrant = {
  grantee: { kind: AccessGranteeKind.Role, roleId: "officer" },
  level: AccessLevel.Manage,
};
const CITIZEN_MANAGE_GRANT: AccessGrant = {
  grantee: { kind: AccessGranteeKind.Citizen, citizenId: "viewer" },
  level: AccessLevel.Manage,
};

const getSets = (
  source: EventMembershipSource,
  currentViewer: EventMembershipViewer,
  options = WITH_EVENT_MANAGE,
) =>
  Object.values(EventMembershipSet).filter((set) =>
    isInEventMembershipSet(set, source, currentViewer, options),
  );

describe("event membership sets", () => {
  test("the owner is in the owner, manager and viewer sets", () => {
    expect(getSets(event(), viewer({ citizenId: OWNER_ID }))).toEqual([
      EventMembershipSet.Owner,
      EventMembershipSet.Managers,
      EventMembershipSet.Viewers,
    ]);
  });

  test("Manage grants of citizens and roles make managers", () => {
    const managedEvent = event({
      grants: [OFFICER_MANAGE_GRANT, CITIZEN_MANAGE_GRANT],
    });

    expect(getSets(managedEvent, viewer())).toEqual([
      EventMembershipSet.Managers,
      EventMembershipSet.Viewers,
    ]);
    expect(
      getSets(
        managedEvent,
        viewer({ citizenId: "other", roleIds: new Set(["officer"]) }),
      ),
    ).toEqual([EventMembershipSet.Managers, EventMembershipSet.Viewers]);
  });

  test("View grants make viewers, an everyone grant makes the event public", () => {
    expect(
      getSets(
        event({ grants: [MEMBER_VIEW_GRANT] }),
        viewer({ roleIds: new Set(["member"]) }),
      ),
    ).toEqual([EventMembershipSet.Viewers]);
    expect(getSets(event({ grants: [MEMBER_VIEW_GRANT] }), viewer())).toEqual(
      [],
    );
    expect(getSets(event({ grants: [PUBLIC_GRANT] }), viewer())).toEqual([
      EventMembershipSet.Viewers,
    ]);
  });

  test("`event;manage` makes a manager only with the option", () => {
    const holder = viewer({ hasEventManage: true });

    expect(getSets(event(), holder, WITH_EVENT_MANAGE)).toEqual([
      EventMembershipSet.Managers,
      EventMembershipSet.Viewers,
    ]);
    expect(getSets(event(), holder, WITHOUT_EVENT_MANAGE)).toEqual([]);
  });

  test("an active participation makes a participant, not a viewer", () => {
    expect(getSets(event(), viewer({ isActiveParticipant: true }))).toEqual([
      EventMembershipSet.Participants,
    ]);
  });

  test("a deleted event has no members", () => {
    expect(
      getSets(
        event({
          deletedAt: new Date(),
          grants: [PUBLIC_GRANT, CITIZEN_MANAGE_GRANT],
        }),
        viewer({
          citizenId: OWNER_ID,
          hasEventManage: true,
          isActiveParticipant: true,
        }),
      ),
    ).toEqual([]);
  });

  test("the managers and the viewers agree with the capabilities of the engine", () => {
    const sources = [
      event(),
      event({ grants: [PUBLIC_GRANT] }),
      event({ grants: [MEMBER_VIEW_GRANT, OFFICER_MANAGE_GRANT] }),
      event({ grants: [CITIZEN_MANAGE_GRANT] }),
      event({ ownerId: null, grants: [MEMBER_VIEW_GRANT] }),
      event({ deletedAt: new Date(), grants: [PUBLIC_GRANT] }),
    ];
    const viewers = [
      viewer(),
      viewer({ citizenId: OWNER_ID }),
      viewer({ citizenId: null, roleIds: new Set(["member"]) }),
      viewer({ roleIds: new Set(["officer"]) }),
      viewer({ hasEventManage: true }),
    ];

    for (const source of sources)
      for (const currentViewer of viewers)
        for (const options of [WITH_EVENT_MANAGE, WITHOUT_EVENT_MANAGE]) {
          const capabilities = resolveAccess({
            configuration: EVENT_ACCESS,
            item: source,
            viewer: {
              ...currentViewer,
              hasOverridePermission:
                options.includeEventManagePermission &&
                currentViewer.hasEventManage,
              hasSharePermission: false,
            },
          });

          expect(
            isInEventMembershipSet(
              EventMembershipSet.Managers,
              source,
              currentViewer,
              options,
            ),
          ).toBe(capabilities.canManage);
          expect(
            isInEventMembershipSet(
              EventMembershipSet.Viewers,
              source,
              currentViewer,
              options,
            ),
          ).toBe(capabilities.canView);
        }
  });
});

describe("get event group memberships", () => {
  test("gives the sets of the viewer with `event;manage` as a manager", () => {
    expect(
      getEventGroupMemberships(
        event({ grants: [MEMBER_VIEW_GRANT] }),
        viewer({
          roleIds: new Set(["member"]),
          isActiveParticipant: true,
          positionScopeIds: new Set(["wing"]),
        }),
      ),
    ).toEqual({
      isEventViewer: true,
      isEventParticipant: true,
      isEventManager: false,
      positionScopeIds: new Set(["wing"]),
    });
    expect(
      getEventGroupMemberships(event(), viewer({ hasEventManage: true })),
    ).toMatchObject({ isEventViewer: true, isEventManager: true });
  });

  test("a deleted event gives no memberships", () => {
    expect(
      getEventGroupMemberships(
        event({ deletedAt: new Date() }),
        viewer({ citizenId: OWNER_ID, positionScopeIds: new Set(["wing"]) }),
      ),
    ).toEqual(NO_EVENT_GROUP_MEMBERSHIPS);
  });
});

describe("collect position scope ids for a citizen", () => {
  test("collects assigned positions and all of their ancestors", () => {
    const positions = [
      { id: "fleet", parentPositionId: null, citizenId: null },
      { id: "wing", parentPositionId: "fleet", citizenId: null },
      { id: "squad", parentPositionId: "wing", citizenId: "viewer" },
      { id: "other", parentPositionId: "fleet", citizenId: "someone-else" },
    ] as const;

    const scopeIds = collectPositionScopeIdsForCitizen(positions, "viewer");

    expect(scopeIds).toEqual(new Set(["squad", "wing", "fleet"]));
  });

  test("returns nothing without a citizen or assignment", () => {
    const positions = [
      { id: "fleet", parentPositionId: null, citizenId: "someone-else" },
    ] as const;

    expect(collectPositionScopeIdsForCitizen(positions, null).size).toBe(0);
    expect(collectPositionScopeIdsForCitizen(positions, "viewer").size).toBe(0);
  });

  test("survives a corrupted parent cycle", () => {
    const positions = [
      { id: "a", parentPositionId: "b", citizenId: "viewer" },
      { id: "b", parentPositionId: "a", citizenId: null },
    ] as const;

    const scopeIds = collectPositionScopeIdsForCitizen(positions, "viewer");

    expect(scopeIds).toEqual(new Set(["a", "b"]));
  });
});
