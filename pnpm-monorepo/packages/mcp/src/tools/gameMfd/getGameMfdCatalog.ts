import {
  getGameMfdCatalog,
  getGameMfdCatalogInputSchema,
} from "@sam-monorepo/application";
import {
  AuditEventType,
  DashboardAccentColor,
  DashboardGroupLayout,
  DashboardGroupSource,
  DashboardSituation,
  DashboardSpacing,
  DashboardTemplateId,
  DashboardWidgetGroup,
  DashboardWidgetSettings,
  DashboardWidgetType,
  GaugeDisplay,
  GaugeFieldId,
} from "@sam-monorepo/domain";
import * as z from "zod";
import {
  defineTool,
  READ_ONLY_TOOL_ANNOTATIONS,
} from "../../toolDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { isGameMfdToolVisible } from "./gameMfdOutputSchema.js";

const sizeOutputSchema = z.strictObject({
  width: z.int().describe("Columns."),
  height: z.int().describe("Rows."),
});

export const getGameMfdCatalogTool = defineTool({
  name: "get_game_mfd_catalog",
  group: ToolGroup.GameMfd,
  title: "Get the Game MFD catalog",
  description:
    "Gives all that a dashboard of the Game MFD can contain: the templates, the widget types with their sizes and their settings, the fields of the gauges, the actions of the game, the accent colors, the spacings, the situations that open a page, the sources and the layouts of a group widget, and the limits. Read it before create_game_mfd_dashboard and before you add or change a widget. It is the same for all users and contains no data of the game.",
  annotations: READ_ONLY_TOOL_ANNOTATIONS,
  readAuditEventType: AuditEventType.GAME_MFD_CATALOG_READ,
  inputSchema: getGameMfdCatalogInputSchema,
  outputSchema: z.strictObject({
    templates: z
      .array(
        z.strictObject({
          id: z.enum(DashboardTemplateId),
          name: z.string(),
          description: z.string(),
          pages: z.array(
            z.strictObject({
              name: z.string(),
              columns: z.int(),
              rows: z.int(),
            }),
          ),
        }),
      )
      .describe("The values for template_id of create_game_mfd_dashboard."),
    widget_types: z.array(
      z.strictObject({
        type: z.enum(DashboardWidgetType),
        name: z
          .string()
          .describe(
            "The title of most widgets with label null. A gauge shows the name of its value and an action the name of its action. The flight instruments, the compass, the ship, the configuration, both modes, the CrimeStat, the session and the pages show no title.",
          ),
        description: z.string(),
        group: z.enum(DashboardWidgetGroup),
        minimum_size: sizeOutputSchema,
        default_size: sizeOutputSchema,
        maximum_size: sizeOutputSchema,
        settings: z
          .enum(DashboardWidgetSettings)
          .describe("The fields of the widget, see widget_settings."),
      }),
    ),
    widget_settings: z
      .array(
        z.strictObject({
          settings: z.enum(DashboardWidgetSettings),
          fields: z.array(
            z.strictObject({ name: z.string(), description: z.string() }),
          ),
        }),
      )
      .describe(
        "The fields that a widget has besides id, type, x, y, width, height and label. All are required, and no other field is allowed.",
      ),
    gauge_fields: z
      .array(
        z.strictObject({
          id: z.enum(GaugeFieldId),
          name: z.string(),
          unit: z.string().nullable(),
          maximum: z
            .number()
            .nullable()
            .describe("The end of the scale, or null without a scale."),
          displays: z.array(z.enum(GaugeDisplay)),
        }),
      )
      .describe(
        "The values for field_id and display of a gauge and of a gauge cell.",
      ),
    action_categories: z
      .array(
        z.strictObject({
          category: z.string(),
          actions: z.array(
            z.strictObject({
              name: z.string(),
              is_holdable: z
                .boolean()
                .describe("Whether hold_milliseconds can be a number."),
              is_destructive: z
                .boolean()
                .describe(
                  "True: the player cannot undo it, or it harms the player or the ship. Its button always needs a long press. Tell the user when you add one.",
                ),
            }),
          ),
        }),
      )
      .describe(
        "The values for action_name of an action button and of an action cell.",
      ),
    accent_colors: z
      .array(z.enum(DashboardAccentColor))
      .describe("The values for accent_color of a widget."),
    default_accent_color: z
      .enum(DashboardAccentColor)
      .describe("The color of a widget without accent_color."),
    spacings: z.array(z.enum(DashboardSpacing)),
    default_spacing: z.enum(DashboardSpacing),
    situations: z
      .array(z.enum(DashboardSituation))
      .describe(
        "When a situation starts, the dashboard opens the page that has it in situations. Only one page can have a situation.",
      ),
    group_sources: z
      .array(z.enum(DashboardGroupSource))
      .describe("The values for source of a group widget."),
    group_layouts: z
      .array(z.enum(DashboardGroupLayout))
      .describe("The values for layout of a group widget."),
    limits: z.strictObject({
      document_version: z.int().describe("The version of a document."),
      maximum_owned_dashboards: z.int().describe("For each citizen."),
      maximum_pages: z.int(),
      maximum_page_widgets: z.int(),
      minimum_columns: z.int(),
      maximum_columns: z.int(),
      minimum_rows: z.int(),
      maximum_rows: z.int(),
      maximum_group_citizens: z
        .int()
        .describe("For each group widget, the viewer included."),
      maximum_group_cells: z.int().describe("For each group widget."),
    }),
  }),
  isVisible: isGameMfdToolVisible,
  handler: getGameMfdCatalog,
});
