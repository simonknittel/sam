import {
  PERMISSION_CATALOG,
  PERMISSION_EDITOR_TABS,
  permissionStringRequiresTwoFactorAuthentication,
  type CatalogPermission,
} from "@sam-monorepo/domain";
import type { SkillFile } from "../../skillDefinition.js";

const TWO_FACTOR_AUTHENTICATION_MARK =
  "(requires the two-factor authentication)";

/** The tab, the group and the label of the checkbox on the role page */
const ROLE_PAGE_PLACES: ReadonlyMap<string, string> = new Map(
  PERMISSION_EDITOR_TABS.flatMap((tab) =>
    tab.groups.flatMap((group) =>
      group.permissions.map((permission) => [
        permission.permissionString,
        [tab.title, group.title, permission.shortLabel ?? permission.title]
          .filter(Boolean)
          .join(" → "),
      ]),
    ),
  ),
);

const formatPermission = ({
  permissionString,
  title,
  description,
}: CatalogPermission) =>
  `- \`${permissionString}\`: ${title}${permissionStringRequiresTwoFactorAuthentication(permissionString) ? ` ${TWO_FACTOR_AUTHENTICATION_MARK}` : ""}${description ? ` — ${description}` : ""} (role page: ${ROLE_PAGE_PLACES.get(permissionString)})`;

const formatSection = (
  section: string,
  permissions: readonly CatalogPermission[],
) => `## ${section}\n\n${permissions.map(formatPermission).join("\n")}\n`;

const sections = Map.groupBy<string, CatalogPermission>(
  PERMISSION_CATALOG,
  (permission) => permission.section,
);

/** Made from the catalog of the role page, thus it is always current */
export const catalogReference: SkillFile = {
  path: "references/catalog.md",
  description:
    "All permission strings of the role page of SAM by section, with their German titles, descriptions and places on the role page.",
  content: `# Permission catalog

The permissions that the role page offers as a checkbox, in the sections of the permission matrix. The titles are the German titles of the permission matrix, and the descriptions are the German texts of the role page. "role page" gives the place of the checkbox: the tab, the group (if the tab has groups) and the label of the checkbox. A permission with the mark "${TWO_FACTOR_AUTHENTICATION_MARK}" requires the two-factor authentication of the Discord account (see SKILL.md). The rules for other roles and for notes are not in this list (see SKILL.md).

${Array.from(sections, ([section, permissions]) => formatSection(section, permissions)).join("\n")}`,
};
