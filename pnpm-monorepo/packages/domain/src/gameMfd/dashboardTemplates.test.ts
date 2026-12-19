import { describe, expect, test } from "vitest";
import {
  dashboardDocumentInputSchema,
  listDashboardWidgetProblems,
} from "./dashboardDocument.js";
import {
  createDashboardTemplateDocument,
  DashboardTemplateId,
} from "./dashboardTemplates.js";

describe("createDashboardTemplateDocument()", () => {
  test.each(Object.values(DashboardTemplateId))(
    "%s obeys the rules of a save",
    (templateId) => {
      const document = createDashboardTemplateDocument(templateId);

      const result = dashboardDocumentInputSchema.safeParse(document);
      expect(result.error?.issues ?? []).toEqual([]);
      expect(
        document.pages.flatMap(({ widgets }) =>
          widgets.flatMap(listDashboardWidgetProblems),
        ),
      ).toEqual([]);
    },
  );
});
