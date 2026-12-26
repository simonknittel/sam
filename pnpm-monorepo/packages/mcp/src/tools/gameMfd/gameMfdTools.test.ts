import {
  createActor,
  type ApplicationContext,
} from "@sam-monorepo/application";
import {
  isDashboardWidgetAllowed,
  type DashboardWidgetSettings,
  type PermissionSet,
} from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { TOOL_CATALOG } from "../../catalog.js";
import { ToolGroup } from "../../toolGroup.js";
import { getGameMfdCatalogTool } from "./getGameMfdCatalog.js";

const span = { setStatus: () => span, end: () => undefined };

const context = {
  isRemoteControlProgramTurnedOff: () => Promise.resolve(false),
  tracer: {
    startActiveSpan: (_name: string, callback: (span: unknown) => unknown) =>
      callback(span),
  },
} as unknown as ApplicationContext;

const createTestActor = (
  resource: PermissionSet["resource"],
  hasCitizen = true,
) =>
  createActor({
    userId: "user",
    userRole: null,
    emailConfirmedAt: new Date("2026-01-01T00:00:00Z"),
    citizen: hasCitizen ? { id: "citizen", handle: "Handle" } : null,
    roleIds: new Set(),
    discordUserId: null,
    discordTwoFactorEnabled: null,
    permissionSets: [{ resource, operation: "use" }],
    adminMode: false,
  });

const pilot = createTestActor("remoteControlProgram");

/** One value for each settings field that the catalog names */
const SETTINGS_VALUES: Readonly<Record<string, unknown>> = {
  is_display_only: true,
  field_id: "speed",
  display: "number",
  action_name: "v_lights_on",
  hold_milliseconds: null,
  page_ids: [crypto.randomUUID()],
  source: "everyone",
  citizen_ids: [],
  includes_viewer: true,
  layout: "rows",
  cells: [
    { kind: "gauge", field_id: "speed", display: "number" },
    { kind: "action", action_name: "v_lights_on", hold_milliseconds: null },
  ],
  has_all_keys: true,
};

test("the catalog tells an agent all that it needs to make each widget", async () => {
  const catalog = getGameMfdCatalogTool.outputSchema.parse(
    await getGameMfdCatalogTool.handler(
      context,
      pilot,
      {},
      {
        availableTools: [],
      },
    ),
  ) as {
    readonly widget_types: {
      readonly type: string;
      readonly default_size: {
        readonly width: number;
        readonly height: number;
      };
      readonly settings: DashboardWidgetSettings;
    }[];
    readonly widget_settings: {
      readonly settings: DashboardWidgetSettings;
      readonly fields: { readonly name: string }[];
    }[];
  };
  const fieldsBySettings = new Map(
    catalog.widget_settings.map(({ settings, fields }) => [settings, fields]),
  );

  const widgets = catalog.widget_types.map(
    ({ type, default_size, settings }) => ({
      id: crypto.randomUUID(),
      type,
      x: 0,
      y: 0,
      ...default_size,
      label: null,
      ...Object.fromEntries(
        fieldsBySettings
          .get(settings)!
          .map(({ name }) => [name, SETTINGS_VALUES[name]]),
      ),
    }),
  );

  expect(widgets.length).toBeGreaterThan(0);
  expect(widgets.filter((widget) => !isDashboardWidgetAllowed(widget))).toEqual(
    [],
  );
});

test("only a user of the app with a citizen sees the tools", () => {
  const tools = TOOL_CATALOG.filter(({ group }) => group === ToolGroup.GameMfd);
  const listVisibleNames = (actor: typeof pilot) =>
    tools.filter((tool) => tool.isVisible(actor)).map(({ name }) => name);

  expect(listVisibleNames(pilot)).toHaveLength(tools.length);
  expect(listVisibleNames(createTestActor("logAnalyzer"))).toEqual([]);
  expect(
    listVisibleNames(createTestActor("remoteControlProgram", false)),
  ).toEqual([]);
});
