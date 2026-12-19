"use client";

import {
  createDashboardTemplateDocument,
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

interface Props {
  readonly templateId: DashboardTemplateId;
}

/** The first page of the template with invented values. It fills its parent. */
export const TemplatePreview = ({ templateId }: Props) => {
  const pages = TEMPLATE_DOCUMENTS.get(templateId)?.pages ?? [];
  const [page] = pages;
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
