import {
  createDashboardTemplateDocument,
  createDefaultWidget,
  dashboardDocumentInputSchema,
  DashboardSituation,
  DashboardTemplateId,
  DashboardWidgetType,
  listDashboardWidgetProblems,
  type DashboardDocument,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  addPage,
  addWidget,
  changePageSettings,
  changeWidget,
  findFreePlace,
  getMinimumGrid,
  isPageReachable,
  movePage,
  removePage,
  removeWidget,
  setPageSituation,
} from "./documentChanges";

const expectValid = (document: DashboardDocument) => {
  const { error } = dashboardDocumentInputSchema.safeParse(document);
  expect(error?.issues ?? []).toEqual([]);
  expect(
    document.pages.flatMap(({ widgets }) =>
      widgets.flatMap(listDashboardWidgetProblems),
    ),
  ).toEqual([]);
};

const createPilotDocument = () =>
  createDashboardTemplateDocument(DashboardTemplateId.Pilot);

describe("the changes of the editor", () => {
  test("each type of widget fits into an empty page with valid settings", () => {
    for (const type of Object.values(DashboardWidgetType)) {
      const document = createDashboardTemplateDocument(
        DashboardTemplateId.Empty,
      );
      const page = document.pages[0];
      const place = findFreePlace(page, type);

      expectValid(
        addWidget(
          document,
          page.id,
          createDefaultWidget(type, { id: crypto.randomUUID(), ...place! }, [
            page.id,
          ]),
        ),
      );
    }
  });

  test("a new widget uses a gap, and a full page has no place", () => {
    const document = createPilotDocument();
    const page = document.pages[0];
    expect(findFreePlace(page, DashboardWidgetType.Action)).toBeNull();

    const boost = page.widgets.find(
      ({ type }) => type === (DashboardWidgetType.Boost as string),
    )!;
    const pageWithGap = removeWidget(document, page.id, boost.id).pages[0];

    expect(
      findFreePlace(pageWithGap, DashboardWidgetType.WarningPanel),
    ).toEqual({
      x: boost.x,
      y: boost.y,
      // The smallest size, because the gap has no space for the usual one
      width: 2,
      height: 2,
    });
  });

  test("a widget does not move onto another one or out of the page", () => {
    const document = createPilotDocument();
    const page = document.pages[0];
    const widget = page.widgets[0];

    for (const place of [{ x: 1 }, { x: -1 }, { y: page.rows }])
      expect(changeWidget(document, page.id, { ...widget, ...place })).toEqual(
        document,
      );
  });

  const listTabs = ({ pages }: DashboardDocument) =>
    pages.map(({ widgets }) =>
      widgets.flatMap((widget) =>
        widget.type === (DashboardWidgetType.PageSwitcher as string)
          ? [widget.page_ids]
          : [],
      ),
    );

  test("a new page and the other pages get tabs for all pages", () => {
    const { document } = addPage(createPilotDocument(), "NEW");
    const pageIds = document.pages.map(({ id }) => id);

    expectValid(document);
    expect(listTabs(document)).toEqual([[pageIds], [pageIds], [pageIds]]);
  });

  test("the second page also gives tabs to the first one", () => {
    const { document } = addPage(
      createDashboardTemplateDocument(DashboardTemplateId.Empty),
      "NEW",
    );
    const pageIds = document.pages.map(({ id }) => id);

    expectValid(document);
    expect(listTabs(document)).toEqual([[pageIds], [pageIds]]);
  });

  test("a page without a tab is not reachable", () => {
    const { document, pageId } = addPage(createPilotDocument(), "NEW");
    const getNewPage = ({ pages }: DashboardDocument) =>
      pages.find(({ id }) => id === pageId)!;
    const withoutTabs = {
      ...document,
      pages: document.pages.map((page) => ({
        ...page,
        widgets: page.widgets.filter(
          ({ type }) => type !== (DashboardWidgetType.PageSwitcher as string),
        ),
      })),
    };

    expect(isPageReachable(document, getNewPage(document))).toBe(true);
    expect(isPageReachable(withoutTabs, getNewPage(withoutTabs))).toBe(false);
    expect(isPageReachable(withoutTabs, withoutTabs.pages[0])).toBe(true);
  });

  test("a removed page leaves no tab and no empty page switcher", () => {
    const { document, pageId } = addPage(createPilotDocument(), "NEW");
    expectValid(document);

    const position = {
      id: crypto.randomUUID(),
      x: 0,
      y: 5,
      width: 1,
      height: 1,
    };
    const withSwitcher = addWidget(
      document,
      pageId,
      createDefaultWidget(DashboardWidgetType.PageSwitcher, position, [
        document.pages[0].id,
      ]),
    );
    const changedDocument = removePage(withSwitcher, document.pages[0].id);

    expectValid(changedDocument);
    expect(changedDocument.pages.map(({ name }) => name)).toEqual([
      "ON FOOT",
      "NEW",
    ]);
    const pageIds = changedDocument.pages.map(({ id }) => id);
    expect(listTabs(changedDocument)).toEqual([[pageIds], [pageIds]]);
  });

  test("a situation moves to the other page", () => {
    const document = createPilotDocument();
    const [flightPage, footPage] = document.pages;
    const changedDocument = setPageSituation(
      document,
      footPage.id,
      DashboardSituation.PilotSeat,
      true,
    );

    expectValid(changedDocument);
    expect(changedDocument.pages[0].situations).toEqual([
      DashboardSituation.CrewSeat,
    ]);
    expect(changedDocument.pages[1].situations).toContain(
      DashboardSituation.PilotSeat,
    );
    expect(
      setPageSituation(
        changedDocument,
        flightPage.id,
        DashboardSituation.CrewSeat,
        false,
      ).pages[0].situations,
    ).toEqual([]);
  });

  test("a page moves to the place of another page, and the tabs follow", () => {
    const { document } = addPage(createPilotDocument(), "NEW");
    const [flightId, footId, newId] = document.pages.map(({ id }) => id);
    const changedDocument = movePage(document, newId, flightId);

    expectValid(changedDocument);
    const pageIds = changedDocument.pages.map(({ id }) => id);
    expect(pageIds).toEqual([newId, flightId, footId]);
    expect(listTabs(changedDocument)).toEqual([
      [pageIds],
      [pageIds],
      [pageIds],
    ]);
  });

  test("the grid keeps its widgets", () => {
    const document = createPilotDocument();
    const [flightPage] = document.pages;

    const minimumGrid = getMinimumGrid(flightPage);
    expect(minimumGrid).toEqual({ columns: 16, rows: 9 });
    expectValid(changePageSettings(document, flightPage.id, minimumGrid));
  });
});
