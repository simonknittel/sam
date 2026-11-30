import { describe, expect, test } from "vitest";
import { transformPermissionSetToPermissionString } from "./transformPermissionSetToPermissionString.js";
import { transformPermissionStringToPermissionSet } from "./transformPermissionStringToPermissionSet.js";

describe("transform permission set to permission string", () => {
  test("serializes boolean attribute values the way the comparison reads them", () => {
    expect(
      transformPermissionSetToPermissionString({
        resource: "citizen",
        operation: "read",
        attributes: [{ key: "confirmed", value: true }],
      }),
    ).toBe("citizen;read;confirmed=true");
  });
});

describe("permission string round trip", () => {
  const permissionStrings = [
    "wiki;read",
    "note;manage;noteTypeId=1;classificationLevelId=2",
    "task;read;taskVisibility=*;taskRewardType=silc;taskDeleted=false",
  ];

  test.for(permissionStrings)(
    "survives parsing and serializing: %s",
    (permissionString) => {
      expect(
        transformPermissionSetToPermissionString(
          transformPermissionStringToPermissionSet(permissionString),
        ),
      ).toBe(permissionString);
    },
  );
});
