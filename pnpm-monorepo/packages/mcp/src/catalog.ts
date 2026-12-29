import { createActor, type Actor } from "@sam-monorepo/application";
import {
  ToolKind,
  type CatalogTool,
  type ToolCatalogEntry,
} from "./toolDefinition.js";
import {
  TOOL_GROUP_ORDER,
  TOOL_GROUP_TITLES,
  type ToolGroup,
} from "./toolGroup.js";
import { changelogTools } from "./tools/changelog/index.js";
import { eventsTools } from "./tools/events/index.js";
import { externalAppsTools } from "./tools/externalApps/index.js";
import { fleetTools } from "./tools/fleet/index.js";
import { gameMfdTools } from "./tools/gameMfd/index.js";
import { gamePatchesTools } from "./tools/gamePatches/index.js";
import { lineupTools } from "./tools/lineup/index.js";
import { manualNotificationTools } from "./tools/manualNotifications/index.js";
import { notificationTools } from "./tools/notifications/index.js";
import { penaltyPointsTools } from "./tools/penaltyPoints/index.js";
import { rolesTools } from "./tools/roles/index.js";
import { searchTools } from "./tools/search/index.js";
import { spynetTools } from "./tools/spynet/index.js";
import { statisticsTools } from "./tools/statistics/index.js";
import { systemLogTools } from "./tools/systemLog/index.js";
import { tasksTools } from "./tools/tasks/index.js";
import { usersTools } from "./tools/users/index.js";
import { wikiTools } from "./tools/wiki/index.js";

const compareTools = (first: CatalogTool, second: CatalogTool) =>
  TOOL_GROUP_ORDER.indexOf(first.group) -
    TOOL_GROUP_ORDER.indexOf(second.group) ||
  first.name.localeCompare(second.name, "en");

export const TOOL_CATALOG: readonly CatalogTool[] = [
  ...usersTools,
  ...notificationTools,
  ...searchTools,
  ...spynetTools,
  ...rolesTools,
  ...penaltyPointsTools,
  ...fleetTools,
  ...wikiTools,
  ...eventsTools,
  ...lineupTools,
  ...tasksTools,
  ...manualNotificationTools,
  ...changelogTools,
  ...systemLogTools,
  ...statisticsTools,
  ...gameMfdTools,
  ...gamePatchesTools,
  ...externalAppsTools,
].sort(compareTools);

export const toToolCatalogEntry = (tool: CatalogTool): ToolCatalogEntry => ({
  name: tool.name,
  group: tool.group,
  title: tool.title,
  description: tool.description,
  kind: tool.annotations.readOnlyHint ? ToolKind.Read : ToolKind.Write,
});

export const listToolCatalog = (): ToolCatalogEntry[] =>
  TOOL_CATALOG.map(toToolCatalogEntry);

export interface ToolCatalogGroup {
  readonly group: ToolGroup;
  readonly title: string;
  readonly tools: ToolCatalogEntry[];
}

/**
 * The tools that a connected client of the actor can have, for the app
 * KI-Agenten and the consent page. The admin mode of the grant applies, not the
 * admin mode of the session.
 */
export const listGrantToolGroups = (
  actor: Actor,
  isAdminModeEnabled: boolean,
): ToolCatalogGroup[] => {
  const grantActor = createActor({ ...actor, adminMode: isAdminModeEnabled });
  const catalog = TOOL_CATALOG.filter((tool) => tool.isVisible(grantActor)).map(
    toToolCatalogEntry,
  );

  return TOOL_GROUP_ORDER.map((group) => ({
    group,
    title: TOOL_GROUP_TITLES[group],
    tools: catalog.filter((tool) => tool.group === group),
  })).filter((group) => group.tools.length > 0);
};

const TOOL_NAMES: ReadonlySet<string> = new Set(
  TOOL_CATALOG.map((tool) => tool.name),
);

/**
 * The host checks the names of the tool settings with it, see
 * `mcpToolNameSchema` of the contract package
 */
export const isCatalogToolName = (toolName: string) => TOOL_NAMES.has(toolName);
