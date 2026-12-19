import {
  NOTE_RULE_OPERATIONS,
  ROLE_RULE_OPERATIONS,
  TWO_FACTOR_AUTHENTICATION_PERMISSION_SETS,
  TWO_FACTOR_AUTHENTICATION_ROLE_RULE_OPERATIONS,
  transformPermissionSetToPermissionString,
} from "@sam-monorepo/domain";
import type { SkillDefinition } from "../../skillDefinition.js";
import { catalogReference } from "./catalogReference.js";

const twoFactorAuthenticationPermissions = [
  ...TWO_FACTOR_AUTHENTICATION_PERMISSION_SETS.map(
    (permissionSet) =>
      `\`${transformPermissionSetToPermissionString(permissionSet)}\``,
  ),
  ...TWO_FACTOR_AUTHENTICATION_ROLE_RULE_OPERATIONS.map(
    (operation) => `\`otherRole;${operation};roleId=<role id or *>\``,
  ),
];

export const samPermissionsSkill: SkillDefinition = {
  name: "sam-permissions",
  description:
    "Explains the roles and permissions of SAM and lists them all. Use it when the user asks what a permission does, which one an action needs or why somebody has access, and before you change a role.",
  instructions: `# Permissions in SAM

SAM gives access only through roles. A role has a list of permission strings. A user gets the permissions of the roles of their citizen. A user without a citizen gets no permissions from roles.

## How a citizen gets permissions

- **Role assignment**: a citizen has roles. A role can have levels. Then the role counts only when the citizen has the maximum level. A role without levels always counts.
- **Inheritance**: a role can inherit other roles. The citizen also gets the permissions of the inherited roles, but only of the roles that the role inherits directly (one level). Thus a change of a role also changes the roles that inherit it.
- **Clearance**: to use SAM at all, a user needs \`login;manage\` and a confirmed email. Some permissions also need the two-factor authentication (see below). The MCP server also needs \`mcp;use\`.
- **Permissions that work only together**: the Log Analyzer needs \`logAnalyzer;read\` and \`remoteControlProgram;use\`, also for the own log. Without one of them, the Log Analyzer is not in the list of apps, and its page refuses the access. An admin who assumes a different user cannot use the Remote Control Program, thus also not the Log Analyzer.

## Two-factor authentication

An admin and a user with one of these permissions can use SAM only when Discord reported the two-factor authentication of their Discord account at their last Discord login:

${twoFactorAuthenticationPermissions.map((permission) => `- ${permission}`).join("\n")}

A rule for only one role also requires it. A \`manage\` string of the same resource also requires it. The catalog marks these permissions. Without the two-factor authentication, the web app shows only a page that tells the user to enable it and to log in again with Discord, and the MCP server refuses the requests of the user.

## Permission strings

A permission string is \`<resource>;<operation>\`, optionally followed by attributes \`;<key>=<value>\`. Examples: \`event;read\`, \`task;read;taskDeleted=1\`.

- \`manage\` includes all operations of the same resource. It does not include a string with more attributes: \`task;manage\` does not give \`task;read;taskDeleted=1\`.
- \`negate\` blocks a resource: one negation removes all permissions of the resource, also the permissions from other roles. Example: \`login;negate\` ("Gesperrt") takes the clearance away, also when a different role gives \`login;manage\`.
- A string with attributes and a string without attributes never match. The value \`*\` matches all values of an attribute.
- \`citizen;read\` also controls the citizen pickers of all apps. Without it, a picker stays empty.

## Rules

The role page has two kinds of rules in addition to the catalog:

- **Other roles**: \`otherRole;<operation>;roleId=<role id or *>\`. Operations: ${ROLE_RULE_OPERATIONS.join(", ")}. \`read\` shows the role, \`assign\` gives the role to citizens, \`dismiss\` takes it from citizens.
- **Notes of citizens**: \`note;<operation>;noteTypeId=<note type id or *>;classificationLevelId=<classification level id or *>\`, optionally followed by \`;alsoUnconfirmed=true\` (also the notes that are not confirmed). Operations: ${NOTE_RULE_OPERATIONS.join(", ")}.

## Owners, managers and shares

Event templates, wiki pages, events, tasks, career flows and Game MFD dashboards also give access per item, in addition to the permissions:

- **Owner (Besitzer; for an event: Organisator)**: one citizen. The owner manages the item. Only the owner and the override permission of the kind can transfer the owner: \`event;manage\` for events and templates, \`wiki;manage\` for wiki pages, \`task;manage\` for tasks, \`gameMfd;manage\` for Game MFD dashboards. A wiki page without an own owner has the owner of its parent page.
- **Shares (grants)**: a share gives one level to a citizen, to a role (its members, with the inheritance and the levels of the role) or to everyone. The levels: view (Lesen; for a template also the use for new events), edit (Bearbeiten) and manage (Verwalten or Manager: the settings, the access and the deletion). A higher level includes the lower ones. The managers of an item are the citizens and the roles with the level manage.
- **Per kind**: an event has view (the visibility roles, or everyone for a public event) and manage (the managers). A template has view, edit and manage; to change its shares, the owner and the managers also need \`eventTemplateShare;manage\`. A wiki page has view, edit and manage, and the settings of the page tree apply (see the wiki reference of the skill \`sam-overview\`). A task has only managers; its target group decides who can accept it. A career flow has view and edit for roles, no owner and no managers: only \`career;manage\` changes its shares (Karriere → Einstellungen). A Game MFD dashboard has only view (use and duplicate), and only the owner and \`gameMfd;manage\` change it. All access to it also needs \`remoteControlProgram;use\`, and a share never gives the data of the game.
- **Briefing pages**: the managers of the event manage them. A page gives view and edit to the groups of the event: the participants, a lineup branch, or all who can see the event.
- **Who changes the shares**: the owner, the managers and the override permission.
- **Override**: the override permission gives all levels on all items of the kind. A deleted event, task, career flow or Game MFD dashboard gives nobody access, and a deleted template gives access only to its owner and \`event;manage\`.

## Role tags

A role tag (Tag) groups roles, for example "Führung". A tag has a name, an optional description (a tooltip) and an optional icon. It gives no permissions and changes no access. In the role pickers of the web app, the search also finds the tags, and a click on a tag shows only the roles of the tag. It selects no role. The IAM app has a page "Tags", and the role page shows the tags of the role. To change tags, a user needs \`role;manage\`. A user sees a tag only when the user sees at least one role of the tag (\`otherRole;read\`); with \`role;manage\`, the user sees all tags, also the tags without roles.

## Catalog

[references/catalog.md](references/catalog.md) lists all permissions of the role page with their German titles, their descriptions and their places on the role page. Read it when the user asks what a permission does or which permission an action needs. When you show a permission to the user, give its German title, because the permission matrix shows this title. When the user must find the checkbox on the role page, also give its place (tab, group and label).

## Tools

- \`list_roles\` and \`get_role\`: the roles that the user can see, with their tags. \`list_roles\` can filter by one tag. Only with \`role;manage\`, \`get_role\` gives the permission strings of a role.
- \`list_role_tags\`: the tags that the user can see with the ids of their roles.
- \`list_citizens\` with a role filter: the citizens who have the role directly (also below its maximum level). For the effect of a change, also filter by the roles that inherit it.
- \`change_role_permissions\`: adds and removes permission strings of a role. Only catalog strings and rules can be added.
- \`update_role\`: the name, the description, the levels and the inactivity rules of a role, and its tags (add and remove).
- \`create_role_tag\`, \`update_role_tag\` and \`delete_role_tag\`: create a tag, change its name, its description and its roles (add and remove), and delete it. A deleted tag cannot be restored, and its roles stay.

To change the permissions of a role:

1. Find the role with \`list_roles\` and read its permission strings with \`get_role\`.
2. Select the strings from the catalog. Remember \`manage\`, the negations and the inheritance.
3. Tell the user the change and its effect (all citizens of the role and of the roles that inherit it). When you add a permission that requires the two-factor authentication, also tell the user that each of these citizens without it cannot use SAM until a Discord login reports it. Get a confirmation.
4. Call \`change_role_permissions\` with the strings to add and to remove.
`,
  files: [catalogReference],
};
