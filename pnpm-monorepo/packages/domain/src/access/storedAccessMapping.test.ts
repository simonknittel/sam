import {
  EventTemplateAccessType,
  EventVisibility,
  WikiPageAccessType,
  WikiPageEditability,
  WikiPageEventScope,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import { describe, expect, test } from "vitest";
import { AccessGranteeKind } from "./accessGrantee.js";
import { AccessLevel } from "./accessLevel.js";
import {
  getMigratedEventOwnerId,
  mapEventManagersToGrants,
  mapEventTemplateRoleAccessToGrants,
  mapEventVisibilityToGrants,
  mapEventWikiScopesToFields,
  mapWikiPageAccessToFields,
} from "./storedAccessMapping.js";

/**
 * The grants and settings of the access shapes that the database stored
 * before the grants
 */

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
});

describe("event mapping", () => {
  test("PUBLIC becomes an everyone grant, the roles View grants and the managers except the owner Manage grants", () => {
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
    expect(
      mapEventManagersToGrants(["citizen", "citizen", "owner"], "owner"),
    ).toEqual([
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
