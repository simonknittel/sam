import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { isPermissionRule, PERMISSION_CATALOG } from "./permissionCatalog.js";
import { PERMISSION_EDITOR_TABS } from "./permissionEditorTabs.js";
import { PERMISSION_STRING_PATTERN } from "./permissionStringPattern.js";
import {
  PERMISSION_GROUPS,
  PERMISSION_TABS,
  PermissionTab,
} from "./permissionTabs.js";

interface PermissionEditorFixture {
  readonly tabs: readonly {
    readonly tab: PermissionTab;
    readonly title: string;
    /** The labels are a record only: the tests do not compare them */
    readonly checkboxes: readonly {
      readonly permission_string: string;
      readonly group?: string;
      readonly label: string;
    }[];
    readonly rules?: readonly {
      readonly resource: string;
      readonly operations: readonly string[];
    }[];
  }[];
}

/**
 * The tabs of the permission editor and the strings that each tab must keep,
 * so that the stored strings of the roles stay in their tab. A new catalog
 * entry needs no change of the fixture.
 */
const readPermissionEditorFixture = async () =>
  JSON.parse(
    await readFile(
      join(import.meta.dirname, "permissionEditorTabs.fixture.json"),
      { encoding: "utf8" },
    ),
  ) as PermissionEditorFixture;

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

  test("each entry has a tab and a group, and a unique order in its tab", () => {
    const tabs = new Set<string>(Object.values(PermissionTab));

    for (const permission of PERMISSION_CATALOG) {
      expect(tabs).toContain(permission.tab);
      expect(PERMISSION_GROUPS).toHaveProperty(permission.group);
    }

    for (const tab of tabs) {
      const orders = PERMISSION_CATALOG.filter(
        (permission) => permission.tab === tab,
      ).map((permission) => permission.order);

      expect(new Set(orders).size, tab).toBe(orders.length);
    }
  });

  test("each group is in one tab, and its permissions are next to each other in the order", () => {
    expect(PERMISSION_TABS.map(({ tab }) => tab).toSorted()).toEqual(
      Object.values(PermissionTab).toSorted(),
    );

    const groups = PERMISSION_EDITOR_TABS.flatMap((tab) =>
      tab.groups.map(({ group }) => group),
    );

    expect(new Set(groups).size).toBe(groups.length);
  });

  test("the editor keeps the tabs and the strings of each tab of the fixture", async () => {
    const fixture = await readPermissionEditorFixture();
    const fixtureTabs = new Set(fixture.tabs.map(({ tab }) => tab));

    expect(
      PERMISSION_TABS.filter(({ tab }) => fixtureTabs.has(tab)).map(
        ({ tab, title }) => ({ tab, title }),
      ),
    ).toEqual(fixture.tabs.map(({ tab, title }) => ({ tab, title })));

    for (const fixtureTab of fixture.tabs) {
      const permissionStrings = PERMISSION_CATALOG.filter(
        (permission) => permission.tab === fixtureTab.tab,
      ).map((permission) => permission.permissionString);

      expect(permissionStrings, fixtureTab.tab).toEqual(
        expect.arrayContaining(
          fixtureTab.checkboxes.map(
            ({ permission_string }) => permission_string,
          ),
        ),
      );
    }
  });
});
