import { describe, expect, test } from "vitest";
import { getPermissionSetsByRoles } from "./getPermissionSetsByRoles.js";

const roleWith = (...permissionStrings: string[]) => ({
  permissionStrings: permissionStrings.map((permissionString) => ({
    permissionString,
  })),
});

describe("get permission sets by roles", () => {
  test("flattens the strings of all roles, removes duplicates and keeps strings that differ in attributes", () => {
    expect(
      getPermissionSetsByRoles([
        roleWith("wiki;read", "note;manage;noteTypeId=1"),
        roleWith("task;read", "wiki;read"),
        roleWith("note;manage;noteTypeId=2", "task;read"),
      ]),
    ).toEqual([
      { resource: "wiki", operation: "read" },
      {
        resource: "note",
        operation: "manage",
        attributes: [{ key: "noteTypeId", value: "1" }],
      },
      { resource: "task", operation: "read" },
      {
        resource: "note",
        operation: "manage",
        attributes: [{ key: "noteTypeId", value: "2" }],
      },
    ]);
  });
});
