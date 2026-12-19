import { arrayMove } from "@dnd-kit/sortable";
import {
  createDefaultWidget,
  DASHBOARD_PAGE_LIMITS,
  DASHBOARD_WIDGETS,
  DashboardWidgetType,
  isDashboardWidgetOverlapping,
  isInsideDashboardPage,
  MAXIMUM_DASHBOARD_PAGE_WIDGETS,
  type DashboardDocument,
  type DashboardPage,
  type DashboardSituation,
  type DashboardWidgetPlace,
  type DashboardWidgetSize,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";

/**
 * The changes of the editor. Each one gives a new document that obeys the
 * rules of a save (see `dashboardDocumentInputSchema`).
 */

/** `ignoredWidgetId`: the widget that gets the place */
export const isPlaceFree = (
  page: DashboardPage,
  place: DashboardWidgetPlace,
  ignoredWidgetId?: string,
) =>
  isInsideDashboardPage(page, place) &&
  page.widgets.every(
    (widget) =>
      widget.id === ignoredWidgetId ||
      !isDashboardWidgetOverlapping(widget, place),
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

const hasPageIds = (
  widget: StoredDashboardWidget,
): widget is StoredDashboardWidget & { page_ids: string[] } =>
  widget.type === (DashboardWidgetType.PageSwitcher as string) &&
  Array.isArray(widget.page_ids);

/** Changes nothing when the page has no space */
const addPageSwitcher = (
  page: DashboardPage,
  pageIds: readonly string[],
  place: DashboardWidgetPlace | null = findFreePlace(
    page,
    DashboardWidgetType.PageSwitcher,
  ),
): DashboardPage =>
  place && page.widgets.length < MAXIMUM_DASHBOARD_PAGE_WIDGETS
    ? {
        ...page,
        widgets: [
          ...page.widgets,
          createDefaultWidget(
            DashboardWidgetType.PageSwitcher,
            {
              id: crypto.randomUUID(),
              x: place.x,
              y: place.y,
              width: place.width,
              height: place.height,
            },
            pageIds,
          ),
        ],
      }
    : page;

/**
 * With the grid of the page before it, and with tabs, else nobody can open or
 * leave the page. A page switcher that has all pages also gets the new one.
 * One that has only some pages stays: the user selected them.
 */
export const addPage = (
  document: DashboardDocument,
  name: string,
): { readonly document: DashboardDocument; readonly pageId: string } => {
  const previousPage = document.pages.at(-1)!;
  const previousPageIds = document.pages.map(({ id }) => id);
  const pageId = crypto.randomUUID();
  const pageIds = [...previousPageIds, pageId];

  const pages = document.pages.map((page) => {
    const hadTabs = page.widgets.some(hasPageIds);
    const changedPage = {
      ...page,
      widgets: page.widgets.map((widget) =>
        hasPageIds(widget) &&
        previousPageIds.every((id) => widget.page_ids.includes(id))
          ? { ...widget, page_ids: pageIds }
          : widget,
      ),
    };

    // A single page needs no tabs until now
    return document.pages.length === 1 && !hadTabs
      ? addPageSwitcher(changedPage, pageIds)
      : changedPage;
  });
  const newPage = addPageSwitcher(
    {
      id: pageId,
      name,
      columns: previousPage.columns,
      rows: previousPage.rows,
      situations: [],
      widgets: [],
    },
    pageIds,
    previousPage.widgets.find(hasPageIds),
  );

  return { document: { ...document, pages: [...pages, newPage] }, pageId };
};

/**
 * Whether the user can open the page: it is the first one, another page has a
 * tab for it, or it opens automatically
 */
export const isPageReachable = (
  { pages }: DashboardDocument,
  { id: pageId, situations }: DashboardPage,
) =>
  pages[0]?.id === pageId ||
  situations.length > 0 ||
  pages.some(
    ({ id, widgets }) =>
      id !== pageId &&
      widgets.some(
        (widget) => hasPageIds(widget) && widget.page_ids.includes(pageId),
      ),
  );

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

/**
 * The page goes to the place of the other page. The tabs of the page switchers
 * follow the order of the pages.
 */
export const movePage = (
  document: DashboardDocument,
  pageId: string,
  otherPageId: string,
): DashboardDocument => {
  const pageIds = document.pages.map(({ id }) => id);
  const pages = arrayMove(
    [...document.pages],
    pageIds.indexOf(pageId),
    pageIds.indexOf(otherPageId),
  );

  return {
    ...document,
    pages: pages.map((page) => ({
      ...page,
      widgets: page.widgets.map((widget) =>
        hasPageIds(widget)
          ? {
              ...widget,
              page_ids: pages
                .map(({ id }) => id)
                .filter((id) => widget.page_ids.includes(id)),
            }
          : widget,
      ),
    })),
  };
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
