import { describe, expect, test } from "vitest";
import { isCatalogPermissionString } from "../permissions/permissionCatalog.js";
import { isEventRelativeGranteeKind } from "./accessGrantee.js";
import {
  AccessItemKind,
  getAccessItemKindConfiguration,
  type AccessPermission,
} from "./accessItemKind.js";

const configurations = Object.values(AccessItemKind).map((kind) =>
  getAccessItemKindConfiguration(kind),
);

const toPermissionString = ({ resource, operation }: AccessPermission) =>
  `${resource};${operation}`;

describe("access item kind configurations", () => {
  test("each kind has its own configuration", () => {
    expect(configurations.map(({ kind }) => kind)).toEqual(
      Object.values(AccessItemKind),
    );
  });

  test("the override and share permissions are permissions of the role page", () => {
    for (const { overridePermission, sharePermission } of configurations) {
      expect(
        isCatalogPermissionString(toPermissionString(overridePermission)),
      ).toBe(true);
      if (sharePermission)
        expect(
          isCatalogPermissionString(toPermissionString(sharePermission)),
        ).toBe(true);
    }
  });

  test("only the briefing pages have event groups as grantees", () => {
    const kindsWithEventGroups = configurations
      .filter(({ allowedGranteeKinds }) =>
        allowedGranteeKinds.some((granteeKind) =>
          isEventRelativeGranteeKind(granteeKind),
        ),
      )
      .map(({ kind }) => kind);

    expect(kindsWithEventGroups).toEqual([AccessItemKind.BriefingPage]);
  });

  test("`event;manage` is the override of the event kinds", () => {
    for (const kind of [
      AccessItemKind.EventTemplate,
      AccessItemKind.BriefingPage,
      AccessItemKind.Event,
    ])
      expect(getAccessItemKindConfiguration(kind).overridePermission).toEqual({
        resource: "event",
        operation: "manage",
      });
  });
});
