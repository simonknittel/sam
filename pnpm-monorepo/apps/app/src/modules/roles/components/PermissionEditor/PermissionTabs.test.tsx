import { TooltipProvider } from "@/modules/common/components/Tooltip";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import { PERMISSION_EDITOR_TABS, PermissionTab } from "@sam-monorepo/domain";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { PermissionsProvider } from "../PermissionsContext";
import { RolesContextProvider } from "../RolesContext";
import { PermissionTabs } from "./PermissionTabs";

const role = {
  id: "target-role",
  name: "Zielrolle",
  iconId: null,
  description: null,
  maxLevel: null,
  icon: null,
  thumbnail: null,
} satisfies BadgeRole;

/** One stored rule of each kind, so that each rule editor renders an input */
const RULE_STRINGS: Readonly<Partial<Record<PermissionTab, string>>> = {
  [PermissionTab.Citizen]:
    "note;read;noteTypeId=note-type;classificationLevelId=*;alsoUnconfirmed=true",
  [PermissionTab.Other]: `otherRole;assign;roleId=${role.id}`,
};

interface SubmittedInput {
  readonly type?: string;
  readonly name: string;
  readonly isChecked: boolean;
}

/** The inputs with a name: the form submits only these */
const getSubmittedInputs = (html: string): SubmittedInput[] =>
  Array.from(html.matchAll(/<input[^>]*>/g), ([input]) => ({
    type: /type="([^"]*)"/.exec(input)?.[1],
    name: /name="([^"]*)"/.exec(input)?.[1] ?? "",
    isChecked: input.includes(' checked=""'),
  })).filter(({ name }) => name);

const getNames = (inputs: readonly SubmittedInput[]) =>
  inputs.map(({ name }) => name);

const renderPermissionTabs = (permissionStrings: readonly string[]) =>
  renderToStaticMarkup(
    <TooltipProvider>
      <RolesContextProvider roles={[role]} tags={[]}>
        <PermissionsProvider
          role={{
            permissionStrings: permissionStrings.map((permissionString) => ({
              permissionString,
            })),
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

test("each tab offers the strings of the catalog and its rules", () => {
  const markup = renderPermissionTabs(Object.values(RULE_STRINGS));

  const tabTitles = Array.from(
    markup.matchAll(/<button[^>]*role="tab"[^>]*>(.*?)<\/button>/g),
    ([, content]) => content?.replace(/<[^>]*>/g, "").trim(),
  );
  /** The panels do not nest, thus each part holds one panel */
  const panels = markup.split(/(?=<div[^>]*role="tabpanel")/).slice(1);

  expect(tabTitles).toEqual(PERMISSION_EDITOR_TABS.map(({ title }) => title));
  expect(panels).toHaveLength(PERMISSION_EDITOR_TABS.length);

  for (const [index, tab] of PERMISSION_EDITOR_TABS.entries()) {
    const panel = panels[index] ?? "";
    const ruleString = RULE_STRINGS[tab.tab];
    const inputs = getSubmittedInputs(panel);

    expect(
      getNames(inputs.filter(({ type }) => type === "checkbox")),
      tab.tab,
    ).toEqual(
      tab.groups.flatMap(({ permissions }) =>
        permissions.map(({ permissionString }) => permissionString),
      ),
    );
    expect(
      getNames(inputs.filter(({ type }) => type === "hidden")),
      tab.tab,
    ).toEqual(ruleString ? [ruleString] : []);
  }
});

test("the stored strings of the catalog are checked", () => {
  const storedStrings = [
    "organizationMembership;read;alsoVisibilityRedacted=true",
    "task;create;taskVisibility=PERSONALIZED;taskRewardType=NEW_SILC",
  ];
  const markup = renderPermissionTabs(storedStrings);

  expect(
    getNames(getSubmittedInputs(markup).filter(({ isChecked }) => isChecked)),
  ).toEqual(storedStrings);
});
