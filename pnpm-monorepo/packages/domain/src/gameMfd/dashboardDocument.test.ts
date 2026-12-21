import { describe, expect, test } from "vitest";
import { CapabilityId } from "../remoteControlProgram/catalog.js";
import {
  DASHBOARD_PAGE_LIMITS,
  DashboardAccentColor,
  dashboardDocumentInputSchema,
  dashboardDocumentSchema,
  DashboardGroupCellKind,
  DashboardGroupLayout,
  DashboardGroupSource,
  isDashboardWidgetAllowed,
  listDashboardCapabilityIds,
  listDashboardGroupCapabilityIds,
  listDashboardGroupCitizenIds,
  listDashboardGroupWidgets,
  listDashboardWidgetProblems,
  MAXIMUM_DASHBOARD_GROUP_ENTRIES,
  MAXIMUM_DASHBOARD_PAGE_WIDGETS,
  MAXIMUM_DASHBOARD_PAGES,
  parseDashboardWidget,
} from "./dashboardDocument.js";
import { DashboardSituation } from "./dashboardSituations.js";
import { GaugeDisplay, GaugeFieldId } from "./gaugeFields.js";
import {
  DASHBOARD_WIDGETS,
  DashboardWidgetSettings,
  DashboardWidgetType,
  listDashboardWidgetTypes,
} from "./widgetCatalog.js";

const createWidget = (fields: Readonly<Record<string, unknown>> = {}) => ({
  id: crypto.randomUUID() as string,
  type: DashboardWidgetType.CrimeStat as string,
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

const GAUGE_CELL = {
  kind: DashboardGroupCellKind.Gauge,
  field_id: GaugeFieldId.Health,
  display: GaugeDisplay.Bar,
};

const ACTION_CELL = {
  kind: DashboardGroupCellKind.Action,
  action_name: "v_lights",
  hold_milliseconds: null,
};

const createGroup = (fields: Readonly<Record<string, unknown>> = {}) =>
  createWidget({
    type: DashboardWidgetType.Group,
    source: DashboardGroupSource.Everyone,
    citizen_ids: [],
    includes_viewer: false,
    layout: DashboardGroupLayout.Rows,
    cells: [GAUGE_CELL, ACTION_CELL],
    has_all_keys: true,
    ...fields,
  });

/** Valid record ids, like the ids of the citizens */
const createCitizenIds = (count: number) =>
  Array.from({ length: count }, (_, index) => `citizen${index}`);

describe("widget catalog", () => {
  test("the sizes of each type are in order and fit on the largest page", () => {
    for (const [type, { sizes }] of Object.entries(DASHBOARD_WIDGETS))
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
      ...listDashboardWidgetTypes(DashboardWidgetSettings.Control).map((type) =>
        createWidget({ type, is_display_only: true }),
      ),
      ...listDashboardWidgetTypes(DashboardWidgetSettings.None).map((type) =>
        createWidget({ type }),
      ),
      createGauge(GaugeFieldId.Speed, GaugeDisplay.Number),
      createAction("v_lights_on", null),
      createSwitcher(crypto.randomUUID()),
      createGroup(),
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
      createWidget({ accent_color: DashboardAccentColor.Amber }),
      createGauge(GaugeFieldId.Hull, GaugeDisplay.Ring),
      createGauge(GaugeFieldId.WarningMissile, GaugeDisplay.Lamp),
      createAction("v_eject", null),
      createAction("v_scanning_trigger_scan", 2_000),
    ])
      expect(isDashboardWidgetAllowed(widget), widget.type).toBe(true);

    for (const widget of [
      createWidget({ is_display_only: true }),
      createWidget({ label: " " }),
      createWidget({ accent_color: "ultraviolet" }),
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

  test("a group widget lists the citizens of its source with the rules of the gauge and the action key", () => {
    const selection = {
      source: DashboardGroupSource.Selection,
      citizen_ids: createCitizenIds(MAXIMUM_DASHBOARD_GROUP_ENTRIES - 1),
    };

    for (const widget of [
      createGroup({ ...selection, includes_viewer: true }),
      createGroup({ source: DashboardGroupSource.SameShard }),
      createGroup({ layout: DashboardGroupLayout.Tiles, cells: [ACTION_CELL] }),
      createGroup({
        cells: [
          { ...ACTION_CELL, action_name: "v_scanning_trigger_scan" },
          { ...ACTION_CELL, hold_milliseconds: null },
        ],
      }),
    ])
      expect(isDashboardWidgetAllowed(widget), JSON.stringify(widget)).toBe(
        true,
      );

    expect(
      listDashboardWidgetProblems(
        createGroup({
          source: DashboardGroupSource.Selection,
          citizen_ids: [
            ...createCitizenIds(MAXIMUM_DASHBOARD_GROUP_ENTRIES - 1),
            "citizen0",
          ],
          includes_viewer: true,
          layout: DashboardGroupLayout.Tiles,
          cells: [
            {
              ...GAUGE_CELL,
              field_id: GaugeFieldId.Speed,
              display: GaugeDisplay.Ring,
            },
            {
              ...ACTION_CELL,
              action_name: "v_eject",
              hold_milliseconds: 2_000,
            },
          ],
        }),
      ).map(({ path, message }) => [path.join("."), message]),
    ).toEqual([
      ["cells.0.display", "The field speed has only these displays: number"],
      ["cells.1.hold_milliseconds", "The action is not holdable"],
      [
        "citizen_ids",
        `A group widget lists at most ${MAXIMUM_DASHBOARD_GROUP_ENTRIES} citizens, the viewer included`,
      ],
      ["citizen_ids.19", "The citizen is already in the selection"],
      ["cells", "The layout tiles has exactly one cell"],
    ]);

    for (const widget of [
      createGroup({ source: DashboardGroupSource.Selection }),
      createGroup({ citizen_ids: ["citizen0"] }),
      createGroup({ ...selection, citizen_ids: ["Not an id"] }),
      createGroup({ cells: [] }),
      createGroup({
        cells: Array.from({ length: 7 }, () => GAUGE_CELL),
      }),
      createGroup({ cells: [{ ...GAUGE_CELL, kind: "text" }] }),
      createGroup({ cells: [{ ...ACTION_CELL, display: GaugeDisplay.Bar }] }),
      createGroup({ layout: "list" }),
    ])
      expect(isDashboardWidgetAllowed(widget), JSON.stringify(widget)).toBe(
        false,
      );
  });

  test("a size outside of the limits of the type is not allowed, but the app still shows it", () => {
    const { minimum, maximum } =
      DASHBOARD_WIDGETS[DashboardWidgetType.Vitals].sizes;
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

test("each problem tells the position in the document, the page, the widget and the rule", () => {
  const [crimeStat, wallet, outside] = [
    createWidget(),
    createWidget({ type: DashboardWidgetType.Wallet, x: 1 }),
    createWidget({ x: 11 }),
  ];
  const switcher = createSwitcher(crypto.randomUUID());
  const situations = [DashboardSituation.Mining];
  const result = dashboardDocumentInputSchema.safeParse({
    version: 1,
    pages: [
      createPage({ situations, widgets: [crimeStat, wallet, outside] }),
      createPage({ name: "Cargo", situations, widgets: [switcher] }),
    ],
  });

  expect(
    result.error?.issues.map(({ path, message }) => [path.join("."), message]),
  ).toEqual([
    [
      "pages.0.widgets.1",
      `The wallet widget ${wallet!.id} on the page "Pilot" overlaps the crime_stat widget ${crimeStat!.id}`,
    ],
    [
      "pages.0.widgets.2",
      `The crime_stat widget ${outside!.id} on the page "Pilot" ends at column 13 and row 2, but the page has 12 columns and 8 rows`,
    ],
    [
      "pages.1.situations.0",
      "The situation mining already opens a page before this page",
    ],
    [
      "pages.1.widgets.0.page_ids.0",
      `The page_switcher widget ${switcher.id} on the page "Cargo" has a tab of a page that does not exist`,
    ],
  ]);

  const listWidgetProblems = (
    widget: Parameters<typeof listDashboardWidgetProblems>[0],
  ) =>
    listDashboardWidgetProblems(widget).map(({ path, message }) => [
      path.join("."),
      message,
    ]);
  expect(listWidgetProblems(createWidget({ type: "hologram" }))).toEqual([
    ["type", "The type of the widget does not exist"],
  ]);
  // The text does not list the 193 actions of the game
  expect(listWidgetProblems(createAction("unknown", null))).toEqual([
    ["action_name", "The action does not exist"],
  ]);
  expect(
    listWidgetProblems(createGauge(GaugeFieldId.Speed, GaugeDisplay.Ring)),
  ).toEqual([["display", "The field speed has only these displays: number"]]);
  expect(listWidgetProblems(createWidget({ width: 1, height: 7 }))).toEqual([
    ["width", "The type crime_stat has a width of 2 to 8 columns"],
    ["height", "The type crime_stat has a height of 1 to 4 rows"],
  ]);
});

test("the dashboard needs the states of its widgets and of the connection", () => {
  const listCapabilityIds = (...pages: readonly unknown[]) =>
    listDashboardCapabilityIds(
      dashboardDocumentSchema.parse({ version: 1, pages }),
    );

  expect(
    listCapabilityIds(
      createPage({ widgets: [createWidget({ type: "hologram" })] }),
    ),
  ).toEqual([CapabilityId.PlayerStatus, CapabilityId.GameSession]);
  expect(
    listCapabilityIds(
      createPage({
        widgets: [
          createGauge(GaugeFieldId.ArmisticeZone, GaugeDisplay.Lamp),
          createWidget({ type: DashboardWidgetType.Wallet }),
        ],
      }),
      createPage(),
    ),
  ).toEqual([
    CapabilityId.PlayerStatus,
    CapabilityId.WalletBalance,
    CapabilityId.Location,
    CapabilityId.GameSession,
  ]);
});

test("the group widgets of a page give the states and the selected citizens", () => {
  const groupPage = createPage({
    widgets: [
      createGroup({
        cells: [
          {
            ...GAUGE_CELL,
            field_id: GaugeFieldId.ArmisticeZone,
            display: GaugeDisplay.Lamp,
          },
        ],
      }),
      createGroup({
        source: DashboardGroupSource.Selection,
        citizen_ids: ["citizen1", "citizen0"],
        cells: [ACTION_CELL],
      }),
      createGroup({
        source: DashboardGroupSource.Selection,
        citizen_ids: ["citizen0", "citizen2"],
      }),
      createGroup({ type: "hologram" }),
    ],
  });
  const document = dashboardDocumentSchema.parse({
    version: 1,
    pages: [groupPage, createPage()],
  });

  expect(listDashboardCapabilityIds(document)).toEqual([
    CapabilityId.PlayerStatus,
    CapabilityId.Location,
    CapabilityId.GameSession,
  ]);
  expect(
    listDashboardGroupCapabilityIds(
      listDashboardGroupWidgets(document.pages[0]!),
    ),
  ).toEqual([
    CapabilityId.PlayerStatus,
    CapabilityId.Location,
    CapabilityId.GameSession,
  ]);
  expect(
    listDashboardGroupCapabilityIds(
      listDashboardGroupWidgets(document.pages[1]!),
    ),
  ).toEqual([]);
  expect(listDashboardGroupCitizenIds(document)).toEqual([
    "citizen1",
    "citizen0",
    "citizen2",
  ]);
});
