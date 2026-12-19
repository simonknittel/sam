import {
  DASHBOARD_PAGE_LIMITS,
  DASHBOARD_WIDGETS,
  DashboardWidgetSettings,
  DashboardWidgetType,
  GaugeDisplay,
  GaugeFieldId,
  type DashboardDocument,
  type DashboardPage,
  type DashboardSituation,
  type DashboardWidget,
  type DashboardWidgetSize,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";

/**
 * The changes of the editor. Each one gives a new document that obeys the
 * rules of a save (see `dashboardDocumentInputSchema`).
 */

export interface DashboardWidgetPlace extends DashboardWidgetSize {
  readonly x: number;
  readonly y: number;
}

const isOverlapping = (
  first: DashboardWidgetPlace,
  second: DashboardWidgetPlace,
) =>
  first.x < second.x + second.width &&
  second.x < first.x + first.width &&
  first.y < second.y + second.height &&
  second.y < first.y + first.height;

/** `ignoredWidgetId`: the widget that gets the place */
export const isPlaceFree = (
  page: DashboardPage,
  place: DashboardWidgetPlace,
  ignoredWidgetId?: string,
) =>
  place.x >= 0 &&
  place.y >= 0 &&
  place.x + place.width <= page.columns &&
  place.y + place.height <= page.rows &&
  page.widgets.every(
    (widget) => widget.id === ignoredWidgetId || !isOverlapping(widget, place),
  );

const findPlaceOfSize = (
  page: DashboardPage,
  size: DashboardWidgetSize,
): DashboardWidgetPlace | null => {
  for (let y = 0; y + size.height <= page.rows; y++)
    for (let x = 0; x + size.width <= page.columns; x++) {
      const place = { x, y, width: size.width, height: size.height };
      if (isPlaceFree(page, place)) return place;
    }

  return null;
};

/**
 * The first free place: with the wanted size, else with the smallest size of
 * the type. Null when the page has no space.
 */
export const findFreePlace = (
  page: DashboardPage,
  type: DashboardWidgetType,
  size: DashboardWidgetSize = DASHBOARD_WIDGETS[type].sizes.default,
) =>
  findPlaceOfSize(page, size) ??
  findPlaceOfSize(page, DASHBOARD_WIDGETS[type].sizes.minimum);

/** A new widget with the settings that the user can change afterwards */
export const createWidget = (
  type: DashboardWidgetType,
  place: DashboardWidgetPlace,
  pageIds: readonly string[],
): DashboardWidget => {
  const base = { id: crypto.randomUUID(), ...place, label: null };

  switch (type) {
    case DashboardWidgetType.Gauge:
      return {
        ...base,
        type,
        field_id: GaugeFieldId.Speed,
        display: GaugeDisplay.Number,
      };
    case DashboardWidgetType.Action:
      return {
        ...base,
        type,
        action_name: "v_lights",
        hold_milliseconds: null,
      };
    case DashboardWidgetType.PageSwitcher:
      return { ...base, type, page_ids: [...pageIds] };
    default:
      return (
        DASHBOARD_WIDGETS[type].settings === DashboardWidgetSettings.Control
          ? { ...base, type, is_display_only: false }
          : { ...base, type }
      ) as DashboardWidget;
  }
};

const changePage = (
  document: DashboardDocument,
  pageId: string,
  change: (page: DashboardPage) => DashboardPage,
): DashboardDocument => ({
  ...document,
  pages: document.pages.map((page) =>
    page.id === pageId ? change(page) : page,
  ),
});

export const addWidget = (
  document: DashboardDocument,
  pageId: string,
  widget: StoredDashboardWidget,
) =>
  changePage(document, pageId, (page) => ({
    ...page,
    widgets: [...page.widgets, widget],
  }));

/** Changes nothing when the new place is not free */
export const changeWidget = (
  document: DashboardDocument,
  pageId: string,
  changedWidget: StoredDashboardWidget,
) =>
  changePage(document, pageId, (page) =>
    isPlaceFree(page, changedWidget, changedWidget.id)
      ? {
          ...page,
          widgets: page.widgets.map((widget) =>
            widget.id === changedWidget.id ? changedWidget : widget,
          ),
        }
      : page,
  );

export const removeWidget = (
  document: DashboardDocument,
  pageId: string,
  widgetId: string,
) =>
  changePage(document, pageId, (page) => ({
    ...page,
    widgets: page.widgets.filter(({ id }) => id !== widgetId),
  }));

/** With the grid of the page before it */
export const addPage = (
  document: DashboardDocument,
  name: string,
): { readonly document: DashboardDocument; readonly pageId: string } => {
  const { columns, rows } = document.pages.at(-1)!;
  const page: DashboardPage = {
    id: crypto.randomUUID(),
    name,
    columns,
    rows,
    situations: [],
    widgets: [],
  };

  return {
    document: { ...document, pages: [...document.pages, page] },
    pageId: page.id,
  };
};

const hasPageIds = (
  widget: StoredDashboardWidget,
): widget is StoredDashboardWidget & { page_ids: string[] } =>
  widget.type === (DashboardWidgetType.PageSwitcher as string) &&
  Array.isArray(widget.page_ids);

/**
 * Also removes the tabs of the page. A page switcher without another tab goes
 * too, because it needs at least one.
 */
export const removePage = (
  document: DashboardDocument,
  pageId: string,
): DashboardDocument => ({
  ...document,
  pages: document.pages
    .filter(({ id }) => id !== pageId)
    .map((page) => ({
      ...page,
      widgets: page.widgets.flatMap((widget) => {
        if (!hasPageIds(widget)) return [widget];

        const pageIds = widget.page_ids.filter((id) => id !== pageId);
        return pageIds.length > 0 ? [{ ...widget, page_ids: pageIds }] : [];
      }),
    })),
});

/** `offset`: -1 moves the page to the left, 1 to the right */
export const movePage = (
  document: DashboardDocument,
  pageId: string,
  offset: -1 | 1,
): DashboardDocument => {
  const index = document.pages.findIndex(({ id }) => id === pageId);
  const otherPage = document.pages[index + offset];
  if (!otherPage) return document;

  const pages = [...document.pages];
  pages[index + offset] = pages[index]!;
  pages[index] = otherPage;

  return { ...document, pages };
};

export const changePageSettings = (
  document: DashboardDocument,
  pageId: string,
  settings: Partial<Pick<DashboardPage, "name" | "columns" | "rows">>,
) => changePage(document, pageId, (page) => ({ ...page, ...settings }));

/** The grid cannot get smaller than its widgets */
export const getMinimumGrid = ({
  widgets,
}: DashboardPage): { readonly columns: number; readonly rows: number } => ({
  columns: Math.max(
    DASHBOARD_PAGE_LIMITS.minimumColumns,
    ...widgets.map(({ x, width }) => x + width),
  ),
  rows: Math.max(
    DASHBOARD_PAGE_LIMITS.minimumRows,
    ...widgets.map(({ y, height }) => y + height),
  ),
});

/** A situation opens only one page, thus another page loses it */
export const setPageSituation = (
  document: DashboardDocument,
  pageId: string,
  situation: DashboardSituation,
  isSelected: boolean,
): DashboardDocument => ({
  ...document,
  pages: document.pages.map((page) => ({
    ...page,
    situations: [
      ...page.situations.filter((other) => other !== situation),
      ...(isSelected && page.id === pageId ? [situation] : []),
    ],
  })),
});
