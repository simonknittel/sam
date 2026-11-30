import type { PermissionSet } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { collectEmbedPermissionStrings } from "./embedToken";

describe("collect embed permission strings", () => {
  const givenPermissionSets: PermissionSet[] = [
    { resource: "event", operation: "read" },
    { resource: "wiki", operation: "manage" },
    {
      resource: "event",
      operation: "manage",
      attributes: [{ key: "roleId", value: "some-role" }],
    },
    { resource: "citizen", operation: "read" },
  ];

  test("keeps only the resources the app declared", () => {
    expect(
      collectEmbedPermissionStrings(givenPermissionSets, ["event"]),
    ).toEqual(["event;manage;roleId=some-role", "event;read"]);
  });

  test("returns an empty array for a user without matching permissions", () => {
    expect(collectEmbedPermissionStrings([], ["event"])).toEqual([]);
    expect(collectEmbedPermissionStrings(givenPermissionSets, [])).toEqual([]);
  });

  test("deduplicates the same permission granted by several roles", () => {
    expect(
      collectEmbedPermissionStrings(
        [
          { resource: "event", operation: "read" },
          { resource: "event", operation: "read" },
        ],
        ["event"],
      ),
    ).toEqual(["event;read"]);
  });

  test("orders deterministically regardless of the role order", () => {
    expect(
      collectEmbedPermissionStrings(givenPermissionSets, ["wiki", "event"]),
    ).toEqual(
      collectEmbedPermissionStrings([...givenPermissionSets].reverse(), [
        "event",
        "wiki",
      ]),
    );
  });
});
