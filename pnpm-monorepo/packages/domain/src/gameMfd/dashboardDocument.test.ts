import { describe, expect, test } from "vitest";
import { CapabilityId } from "../remoteControlProgram/catalog.js";
import {
  DASHBOARD_PAGE_LIMITS,
  dashboardDocumentInputSchema,
  dashboardDocumentSchema,
  isDashboardWidgetAllowed,
  listDashboardCapabilityIds,
  MAXIMUM_DASHBOARD_PAGE_WIDGETS,
  MAXIMUM_DASHBOARD_PAGES,
  parseDashboardWidget,
} from "./dashboardDocument.js";
import { DashboardSituation } from "./dashboardSituations.js";
import { GaugeDisplay, GaugeFieldId } from "./gaugeFields.js";
import {
  CONTROL_DASHBOARD_WIDGET_TYPES,
  DASHBOARD_WIDGET_SIZES,
  DashboardWidgetType,
  DISPLAY_DASHBOARD_WIDGET_TYPES,
} from "./widgetCatalog.js";

const createWidget = (fields: Readonly<Record<string, unknown>> = {}) => ({
  id: crypto.randomUUID() as string,
  type: DashboardWidgetType.Fuel as string,
  x: 0,
  y: 0,
  width: 2,
  height: 2,
  label: null,
  ...fields,
});

const createPage = (fields: Readonly<Record<string, unknown>> = {}) => ({
  id: crypto.randomUUID() as string,
  name: "Pilot",
  columns: 12,
  rows: 8,
  situations: [] as DashboardSituation[],
  widgets: [] as ReturnType<typeof createWidget>[],
  ...fields,
});

const isDocumentAllowed = (...pages: readonly unknown[]) =>
  dashboardDocumentInputSchema.safeParse({ version: 1, pages }).success;

const isPageWithWidgetsAllowed = (...widgets: readonly unknown[]) =>
  isDocumentAllowed(createPage({ widgets }));

const createGauge = (field_id: string, display: string) =>
  createWidget({ type: DashboardWidgetType.Gauge, field_id, display });

const createAction = (action_name: string, hold_milliseconds: number | null) =>
  createWidget({
    type: DashboardWidgetType.Action,
    action_name,
    hold_milliseconds,
  });

const createSwitcher = (...page_ids: readonly string[]) =>
  createWidget({ type: DashboardWidgetType.PageSwitcher, page_ids });

describe("widget catalog", () => {
  test("the sizes of each type are in order and fit on the largest page", () => {
    for (const [type, sizes] of Object.entries(DASHBOARD_WIDGET_SIZES))
      for (const [side, largestPage] of [
        ["width", DASHBOARD_PAGE_LIMITS.maximumColumns],
        ["height", DASHBOARD_PAGE_LIMITS.maximumRows],
      ] as const) {
        const sides = [
          1,
          sizes.minimum[side],
          sizes.default[side],
          sizes.maximum[side],
          largestPage,
        ];
        expect(sides, type).toEqual(
          sides.toSorted((first, second) => first - second),
        );
      }
  });

  test("each type has a schema", () => {
    const widgets = [
      ...CONTROL_DASHBOARD_WIDGET_TYPES.map((type) =>
        createWidget({ type, is_display_only: true }),
      ),
      ...DISPLAY_DASHBOARD_WIDGET_TYPES.map((type) => createWidget({ type })),
      createGauge(GaugeFieldId.Speed, GaugeDisplay.Number),
      createAction("v_lights_on", null),
      createSwitcher(crypto.randomUUID()),
    ];

    expect(
      widgets.map((widget) => parseDashboardWidget(widget)?.type).toSorted(),
    ).toEqual(Object.values(DashboardWidgetType).toSorted());
  });
});

describe("widgets", () => {
  test("the settings belong to the type", () => {
    for (const widget of [
      createWidget({ label: "Tank" }),
      createGauge(GaugeFieldId.Hull, GaugeDisplay.Ring),
      createGauge(GaugeFieldId.WarningMissile, GaugeDisplay.Lamp),
      createAction("v_eject", null),
      createAction("v_scanning_trigger_scan", 2_000),
    ])
      expect(isDashboardWidgetAllowed(widget), widget.type).toBe(true);

    for (const widget of [
      createWidget({ is_display_only: true }),
      createWidget({ label: " " }),
      createGauge("unknown", GaugeDisplay.Number),
      createGauge(GaugeFieldId.Speed, GaugeDisplay.Ring),
      createGauge(GaugeFieldId.Landed, GaugeDisplay.Number),
      createAction("unknown", null),
      createAction("v_eject", 2_000),
      createAction("v_scanning_trigger_scan", 10_001),
      createSwitcher(),
    ])
      expect(isDashboardWidgetAllowed(widget), JSON.stringify(widget)).toBe(
        false,
      );
  });

  test("a size outside of the limits of the type is not allowed, but the app still shows it", () => {
    const { minimum, maximum } =
      DASHBOARD_WIDGET_SIZES[DashboardWidgetType.Vitals];
    const type = DashboardWidgetType.Vitals;

    expect(isDashboardWidgetAllowed(createWidget({ type, ...minimum }))).toBe(
      true,
    );
    for (const size of [
      { width: minimum.width - 1 },
      { height: maximum.height + 1 },
    ]) {
      const widget = createWidget({ type, ...minimum, ...size });
      expect(isDashboardWidgetAllowed(widget)).toBe(false);
      expect(parseDashboardWidget(widget)?.type).toBe(type);
    }
  });

  test("the document keeps all fields of a widget that this release does not know", () => {
    const widget = createWidget({ type: "hologram", colors: ["red"] });
    const document = { version: 1, pages: [createPage({ widgets: [widget] })] };

    expect(dashboardDocumentSchema.parse(document)).toEqual(document);
    expect(parseDashboardWidget(widget)).toBeNull();
    expect(isDashboardWidgetAllowed(widget)).toBe(false);
  });
});

describe("document", () => {
  test("the widgets stay inside the grid and do not overlap", () => {
    expect(
      isPageWithWidgetsAllowed(
        createWidget(),
        createWidget({ x: 2 }),
        createWidget({ y: 2 }),
        createWidget({ x: 10, y: 6 }),
      ),
    ).toBe(true);

    expect(isPageWithWidgetsAllowed(createWidget({ x: 11 }))).toBe(false);
    expect(isPageWithWidgetsAllowed(createWidget({ y: 7 }))).toBe(false);
    expect(isPageWithWidgetsAllowed(createWidget({ x: -1 }))).toBe(false);
    expect(
      isPageWithWidgetsAllowed(createWidget(), createWidget({ x: 1, y: 1 })),
    ).toBe(false);
  });

  test("the limits of the pages and the widgets apply", () => {
    const createWidgets = (count: number) =>
      Array.from({ length: count }, (_, index) =>
        createWidget({
          x: index % 24,
          y: Math.floor(index / 24),
          width: 1,
          height: 1,
        }),
      );
    const createLargePage = (widgetCount: number) =>
      createPage({
        columns: 24,
        rows: 16,
        widgets: createWidgets(widgetCount),
      });
    const createPages = (count: number) =>
      Array.from({ length: count }, () => createPage());

    expect(
      isDocumentAllowed(createLargePage(MAXIMUM_DASHBOARD_PAGE_WIDGETS)),
    ).toBe(true);
    expect(
      isDocumentAllowed(createLargePage(MAXIMUM_DASHBOARD_PAGE_WIDGETS + 1)),
    ).toBe(false);
    expect(isDocumentAllowed(...createPages(MAXIMUM_DASHBOARD_PAGES))).toBe(
      true,
    );
    expect(isDocumentAllowed(...createPages(MAXIMUM_DASHBOARD_PAGES + 1))).toBe(
      false,
    );
    expect(isDocumentAllowed()).toBe(false);
    expect(isDocumentAllowed(createPage({ columns: 1 }))).toBe(false);
    expect(isDocumentAllowed(createPage({ rows: 17 }))).toBe(false);
  });

  test("the ids are unique, and a situation opens one page", () => {
    const page = createPage();
    const widget = createWidget();
    const situations = [DashboardSituation.OnFoot];

    expect(isDocumentAllowed(page, { ...page, name: "Copy" })).toBe(false);
    expect(
      isDocumentAllowed(
        createPage({ widgets: [widget] }),
        createPage({ widgets: [widget] }),
      ),
    ).toBe(false);
    expect(isDocumentAllowed(createPage({ situations }), createPage())).toBe(
      true,
    );
    expect(
      isDocumentAllowed(createPage({ situations }), createPage({ situations })),
    ).toBe(false);
  });

  test("the tabs of a page switcher are pages of the document", () => {
    const otherPage = createPage();
    const isSwitcherAllowed = (...pageIds: readonly string[]) =>
      isDocumentAllowed(
        createPage({ widgets: [createSwitcher(...pageIds)] }),
        otherPage,
      );

    expect(isSwitcherAllowed(otherPage.id)).toBe(true);
    expect(isSwitcherAllowed(otherPage.id, otherPage.id)).toBe(false);
    expect(isSwitcherAllowed(crypto.randomUUID())).toBe(false);
  });
});

test("the dashboard needs the states of its widgets and of the automatic switching", () => {
  const listCapabilityIds = (...pages: readonly unknown[]) =>
    listDashboardCapabilityIds(
      dashboardDocumentSchema.parse({ version: 1, pages }),
    );

  expect(
    listCapabilityIds(
      createPage({
        widgets: [
          createAction("v_lights_on", null),
          createWidget({ type: "hologram" }),
        ],
      }),
    ),
  ).toEqual([]);
  expect(
    listCapabilityIds(
      createPage({
        widgets: [
          createGauge(GaugeFieldId.ArmisticeZone, GaugeDisplay.Lamp),
          createWidget({ type: DashboardWidgetType.Wallet }),
        ],
      }),
      createPage({ widgets: [createWidget()] }),
    ),
  ).toEqual([
    CapabilityId.PlayerStatus,
    CapabilityId.WalletBalance,
    CapabilityId.Location,
  ]);
  expect(
    listCapabilityIds(createPage({ situations: [DashboardSituation.Eva] })),
  ).toEqual([CapabilityId.PlayerStatus, CapabilityId.GameSession]);
});
