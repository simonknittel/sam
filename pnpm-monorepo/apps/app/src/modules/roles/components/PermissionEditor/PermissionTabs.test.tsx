import { TooltipProvider } from "@/modules/common/components/Tooltip";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import {
  PERMISSION_EDITOR_TABS,
  type PermissionTab,
} from "@sam-monorepo/domain";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { PermissionsProvider } from "../PermissionsContext";
import { RolesContextProvider } from "../RolesContext";
import { PermissionTabs } from "./PermissionTabs";

interface PermissionEditorFixture {
  readonly tabs: readonly {
    readonly tab: PermissionTab;
    readonly title: string;
    readonly checkboxes: readonly { readonly permission_string: string }[];
    readonly rules?: readonly {
      readonly resource: string;
      readonly operations: readonly string[];
    }[];
  }[];
}

/** See `permissionCatalog.test.ts` of the domain package */
const readPermissionEditorFixture = async () =>
  JSON.parse(
    await readFile(
      join(
        import.meta.dirname,
        ...Array<string>(7).fill(".."),
        "packages/domain/src/permissions/permissionEditorTabs.fixture.json",
      ),
      { encoding: "utf8" },
    ),
  ) as PermissionEditorFixture;

const role = {
  id: "target-role",
  name: "Zielrolle",
  iconId: null,
  description: null,
  maxLevel: null,
  icon: null,
  thumbnail: null,
} satisfies BadgeRole;

/** One stored rule of each kind, so that the rule editors render an input */
const RULE_STRINGS: Readonly<Record<string, string>> = {
  note: "note;read;noteTypeId=note-type;classificationLevelId=*;alsoUnconfirmed=true",
  otherRole: `otherRole;assign;roleId=${role.id}`,
};

const decodeHtml = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replaceAll("&amp;", "&")
    .trim();

const getAttributeValues = (html: string, pattern: RegExp) =>
  Array.from(html.matchAll(pattern), (match) => decodeHtml(match[1] ?? ""));

const renderPermissionTabs = () =>
  renderToStaticMarkup(
    <TooltipProvider>
      <RolesContextProvider roles={[role]} tags={[]}>
        <PermissionsProvider
          role={{
            permissionStrings: Object.values(RULE_STRINGS).map(
              (permissionString) => ({ permissionString }),
            ),
          }}
        >
          <PermissionTabs
            noteTypes={[{ id: "note-type", name: "Notizart" }]}
            classificationLevels={[
              { id: "classification-level", name: "Geheimhaltungsstufe" },
            ]}
            allRoles={[role]}
          />
        </PermissionsProvider>
      </RolesContextProvider>
    </TooltipProvider>,
  );

test("each tab offers the strings of the catalog and of the fixture, and its rules", async () => {
  const fixture = await readPermissionEditorFixture();
  const markup = renderPermissionTabs();

  const tabTitles = getAttributeValues(
    markup,
    /<button[^>]*role="tab"[^>]*>(.*?)<\/button>/g,
  );
  /** The panels do not nest, thus each part holds one panel */
  const panels = markup.split(/(?=<div[^>]*role="tabpanel")/).slice(1);

  expect(tabTitles).toEqual(PERMISSION_EDITOR_TABS.map(({ title }) => title));
  expect(panels).toHaveLength(PERMISSION_EDITOR_TABS.length);

  for (const [index, tab] of PERMISSION_EDITOR_TABS.entries()) {
    const panel = panels[index] ?? "";
    const fixtureTab = fixture.tabs.find(
      (candidate) => candidate.tab === tab.tab,
    );

    const checkboxNames = getAttributeValues(
      panel,
      /<input[^>]*type="checkbox"[^>]*name="([^"]*)"/g,
    );
    const hiddenNames = getAttributeValues(
      panel,
      /<input[^>]*type="hidden"[^>]*name="([^"]*)"/g,
    );

    expect(checkboxNames, tab.tab).toEqual(
      tab.groups.flatMap(({ permissions }) =>
        permissions.map(({ permissionString }) => permissionString),
      ),
    );
    expect(checkboxNames, tab.tab).toEqual(
      expect.arrayContaining(
        fixtureTab?.checkboxes.map(
          ({ permission_string }) => permission_string,
        ) ?? [],
      ),
    );

    const rules = fixtureTab?.rules ?? [];
    expect(hiddenNames, tab.tab).toEqual(
      rules.map(({ resource }) => RULE_STRINGS[resource]),
    );

    for (const rule of rules) {
      const operationSelect = panel
        .split("<select")
        .find((part) => part.includes('<option value="manage">'));

      expect(
        getAttributeValues(
          operationSelect ?? "",
          /<option[^>]*value="([^"]+)"/g,
        ),
        `${tab.tab}: ${rule.resource}`,
      ).toEqual(rule.operations);
    }
  }
});
