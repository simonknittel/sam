import { describe, expect, test } from "vitest";
import { mergeAccessGrants, type AccessGrant } from "./accessGrant.js";
import { AccessGranteeKind } from "./accessGrantee.js";
import {
  AccessGrantsProblem,
  findAccessGrantsProblem,
} from "./accessGrantsProblem.js";
import {
  BRIEFING_PAGE_ACCESS,
  EVENT_ACCESS,
  EVENT_TEMPLATE_ACCESS,
  TASK_ACCESS,
  WIKI_PAGE_ACCESS,
} from "./accessItemKind.js";
import { AccessLevel } from "./accessLevel.js";

const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

describe("find access grants problem", () => {
  test("accepts the grants that the kind allows", () => {
    expect(
      findAccessGrantsProblem(WIKI_PAGE_ACCESS, [
        roleGrant("member", AccessLevel.View),
        {
          grantee: { kind: AccessGranteeKind.Citizen, citizenId: "citizen" },
          level: AccessLevel.Manage,
        },
        {
          grantee: { kind: AccessGranteeKind.Everyone },
          level: AccessLevel.View,
        },
      ]),
    ).toBeNull();
  });

  test("refuses a level or a grantee kind that the kind does not allow", () => {
    expect(
      findAccessGrantsProblem(EVENT_ACCESS, [
        roleGrant("member", AccessLevel.Edit),
      ]),
    ).toBe(AccessGrantsProblem.LevelNotAllowed);
    /** Only the creation and the transfer write the owner */
    expect(
      findAccessGrantsProblem(TASK_ACCESS, [
        {
          grantee: { kind: AccessGranteeKind.Citizen, citizenId: "citizen" },
          level: AccessLevel.Owner,
        },
      ]),
    ).toBe(AccessGrantsProblem.LevelNotAllowed);
    expect(
      findAccessGrantsProblem(TASK_ACCESS, [
        {
          grantee: { kind: AccessGranteeKind.Everyone },
          level: AccessLevel.Manage,
        },
      ]),
    ).toBe(AccessGrantsProblem.GranteeKindNotAllowed);
    expect(
      findAccessGrantsProblem(WIKI_PAGE_ACCESS, [
        {
          grantee: { kind: AccessGranteeKind.EventParticipants },
          level: AccessLevel.View,
        },
      ]),
    ).toBe(AccessGrantsProblem.GranteeKindNotAllowed);
  });

  test("refuses an everyone grant above View", () => {
    for (const configuration of [EVENT_ACCESS, EVENT_TEMPLATE_ACCESS])
      expect(
        findAccessGrantsProblem(configuration, [
          {
            grantee: { kind: AccessGranteeKind.Everyone },
            level: AccessLevel.Manage,
          },
        ]),
      ).toBe(AccessGrantsProblem.EveryoneAboveView);
  });

  test("refuses a position grant without a position", () => {
    expect(
      findAccessGrantsProblem(BRIEFING_PAGE_ACCESS, [
        {
          grantee: { kind: AccessGranteeKind.Position, positionId: null },
          level: AccessLevel.View,
        },
      ]),
    ).toBe(AccessGrantsProblem.PositionMissing);
  });

  test("refuses a second grant for the same grantee", () => {
    expect(
      findAccessGrantsProblem(WIKI_PAGE_ACCESS, [
        roleGrant("member", AccessLevel.View),
        roleGrant("member", AccessLevel.Edit),
      ]),
    ).toBe(AccessGrantsProblem.DuplicateGrantee);
  });

  test("allows an event one grant for each grantee and level, and counts the limit for each level", () => {
    expect(
      findAccessGrantsProblem(EVENT_ACCESS, [
        roleGrant("member", AccessLevel.View),
        roleGrant("member", AccessLevel.Manage),
      ]),
    ).toBeNull();
    expect(
      findAccessGrantsProblem(EVENT_ACCESS, [
        roleGrant("member", AccessLevel.Manage),
        roleGrant("member", AccessLevel.Manage),
      ]),
    ).toBe(AccessGrantsProblem.DuplicateGrantee);

    const roleIds = Array.from({ length: 50 }, (_, index) => `role-${index}`);
    const viewGrants = roleIds.map((roleId) =>
      roleGrant(roleId, AccessLevel.View),
    );
    const manageGrants = roleIds.map((roleId) =>
      roleGrant(roleId, AccessLevel.Manage),
    );
    expect(
      findAccessGrantsProblem(EVENT_ACCESS, [...viewGrants, ...manageGrants]),
    ).toBeNull();
    expect(
      findAccessGrantsProblem(EVENT_ACCESS, [
        ...viewGrants,
        roleGrant("role-50", AccessLevel.View),
      ]),
    ).toBe(AccessGrantsProblem.TooManyRoleGrants);
  });

  test("refuses more role grants than the limit of the kind", () => {
    const grants = Array.from({ length: 51 }, (_, index) =>
      roleGrant(`role-${index}`, AccessLevel.View),
    );

    expect(findAccessGrantsProblem(WIKI_PAGE_ACCESS, grants.slice(1))).toBe(
      null,
    );
    expect(findAccessGrantsProblem(WIKI_PAGE_ACCESS, grants)).toBe(
      AccessGrantsProblem.TooManyRoleGrants,
    );
  });

  test("refuses more citizen grants than the limit of the kind", () => {
    const grants = Array.from({ length: 101 }, (_, index): AccessGrant => ({
      grantee: {
        kind: AccessGranteeKind.Citizen,
        citizenId: `citizen-${index}`,
      },
      level: AccessLevel.Manage,
    }));

    expect(findAccessGrantsProblem(TASK_ACCESS, grants.slice(1))).toBe(null);
    expect(findAccessGrantsProblem(TASK_ACCESS, grants)).toBe(
      AccessGrantsProblem.TooManyCitizenGrants,
    );
  });
});

describe("merge access grants", () => {
  test("keeps one grant for each grantee with its highest level", () => {
    expect(
      mergeAccessGrants([
        roleGrant("member", AccessLevel.Edit),
        roleGrant("officer", AccessLevel.View),
        roleGrant("member", AccessLevel.View),
        roleGrant("officer", AccessLevel.Manage),
      ]),
    ).toEqual([
      roleGrant("member", AccessLevel.Edit),
      roleGrant("officer", AccessLevel.Manage),
    ]);
  });
});
