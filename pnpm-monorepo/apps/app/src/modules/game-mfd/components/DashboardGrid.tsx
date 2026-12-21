"use client";

import type { DashboardPage, DashboardSpacing } from "@sam-monorepo/domain";
import { WidgetHost } from "../widgets/WidgetHost";
import { HudPanel } from "./hud/HudPanel";

interface Props {
  readonly page: DashboardPage;
  readonly spacing: DashboardSpacing;
  /** The own values are old */
  readonly isStale?: boolean;
}

/**
 * One page of a dashboard. It needs a `DashboardRuntimeProvider`, a
 * `DashboardGroupsProvider` and a `DashboardPagesProvider` around it.
 */
export const DashboardGrid = ({ page, spacing, isStale }: Props) => (
  <HudPanel columns={page.columns} rows={page.rows} spacing={spacing}>
    {page.widgets.map((widget) => (
      <WidgetHost key={widget.id} widget={widget} isStale={isStale} />
    ))}
  </HudPanel>
);
