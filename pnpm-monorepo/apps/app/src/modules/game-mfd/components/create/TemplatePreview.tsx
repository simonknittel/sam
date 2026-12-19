"use client";

import {
  createDashboardTemplateDocument,
  DashboardSituation,
  DashboardTemplateId,
  DEFAULT_DASHBOARD_ACCENT_COLOR,
  DEFAULT_DASHBOARD_SPACING,
  type DashboardDocument,
} from "@sam-monorepo/domain";
import { SampleDashboardProvider } from "../../runtime/SampleDashboardProvider";
import { DashboardGrid } from "../DashboardGrid";

const TEMPLATE_DOCUMENTS = new Map<DashboardTemplateId, DashboardDocument>(
  Object.values(DashboardTemplateId).map((templateId) => [
    templateId,
    createDashboardTemplateDocument(templateId),
  ]),
);

/** For the templates whose first page is also in a different template */
const PREVIEW_SITUATIONS: Partial<
  Readonly<Record<DashboardTemplateId, DashboardSituation>>
> = {
  [DashboardTemplateId.Industry]: DashboardSituation.Mining,
};

interface Props {
  readonly templateId: DashboardTemplateId;
}

/** One page of the template with invented values. It fills its parent. */
export const TemplatePreview = ({ templateId }: Props) => {
  const pages = TEMPLATE_DOCUMENTS.get(templateId)?.pages ?? [];
  const situation = PREVIEW_SITUATIONS[templateId];
  const page =
    pages.find(({ situations }) =>
      situations.some((value) => value === situation),
    ) ?? pages[0];
  if (!page) return null;

  return (
    <SampleDashboardProvider pages={pages} currentPageId={page.id}>
      <DashboardGrid
        page={page}
        accentColor={DEFAULT_DASHBOARD_ACCENT_COLOR}
        spacing={DEFAULT_DASHBOARD_SPACING}
      />
    </SampleDashboardProvider>
  );
};
