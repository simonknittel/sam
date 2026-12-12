import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { isPermissionRule, PERMISSION_CATALOG } from "./permissionCatalog.js";
import {
  PERMISSION_EDITOR_TABS,
  type PermissionEditorTab,
} from "./permissionEditorTabs.js";
import { PERMISSION_STRING_PATTERN } from "./permissionStringPattern.js";
import type { PermissionTab } from "./permissionTabs.js";

/**
 * The strings that each tab of the permission editor must keep, so that the
 * stored strings of the roles stay in their tab. A new catalog entry needs no
 * change of the fixture.
 */
const readPermissionEditorFixture = async () =>
  JSON.parse(
    await readFile(
      join(import.meta.dirname, "permissionEditorTabs.fixture.json"),
      { encoding: "utf8" },
    ),
  ) as Readonly<Record<PermissionTab, string[]>>;

const getPermissionStrings = (tab: PermissionEditorTab) =>
  tab.groups.flatMap((group) =>
    group.permissions.map((permission) => permission.permissionString),
  );

describe("permission catalog", () => {
  test("each string is unique and agrees with the CHECK constraint of the database", () => {
    const permissionStrings = PERMISSION_CATALOG.map(
      (permission) => permission.permissionString,
    );

    expect(new Set(permissionStrings).size).toBe(permissionStrings.length);
    for (const permissionString of permissionStrings)
      expect(permissionString).toMatch(PERMISSION_STRING_PATTERN);
  });

  test("the rules have the format of the role page", () => {
    expect(isPermissionRule("otherRole;assign;roleId=clx123abc")).toBe(true);
    expect(isPermissionRule("otherRole;read;roleId=*")).toBe(true);
    expect(
      isPermissionRule(
        "note;readRedacted;noteTypeId=*;classificationLevelId=clx123abc;alsoUnconfirmed=true",
      ),
    ).toBe(true);

    expect(isPermissionRule("otherRole;read")).toBe(false);
    expect(isPermissionRule("otherRole;delete;roleId=*")).toBe(false);
    expect(isPermissionRule("note;read;noteTypeId=*")).toBe(false);
    expect(
      isPermissionRule(
        "note;read;noteTypeId=*;classificationLevelId=*;alsoUnconfirmed=false",
      ),
    ).toBe(false);
  });

  test("the editor offers each entry once, and each tab has entries", () => {
    expect(
      PERMISSION_EDITOR_TABS.flatMap(getPermissionStrings).toSorted(),
    ).toEqual(
      PERMISSION_CATALOG.map(
        (permission) => permission.permissionString,
      ).toSorted(),
    );

    for (const tab of PERMISSION_EDITOR_TABS)
      expect(getPermissionStrings(tab), tab.tab).not.toHaveLength(0);
  });

  test("each tab keeps the strings of the fixture", async () => {
    const fixture = await readPermissionEditorFixture();

    for (const [fixtureTab, permissionStrings] of Object.entries(fixture)) {
      const tab = PERMISSION_EDITOR_TABS.find(
        (candidate) => candidate.tab === fixtureTab,
      );

      expect(tab && getPermissionStrings(tab), fixtureTab).toEqual(
        expect.arrayContaining(permissionStrings),
      );
    }
  });
});
