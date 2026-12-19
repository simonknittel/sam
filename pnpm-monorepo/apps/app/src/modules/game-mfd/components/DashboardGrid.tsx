"use client";

import type {
  DashboardAccentColor,
  DashboardPage,
  DashboardSpacing,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { WidgetHost } from "../widgets/WidgetHost";
import { HudPanel } from "./hud/HudPanel";

interface Props {
  readonly page: DashboardPage;
  readonly accentColor: DashboardAccentColor;
  readonly spacing: DashboardSpacing;
  readonly isStale?: boolean;
  readonly overlay?: ReactNode;
}

/**
 * One page of a dashboard. It needs a `DashboardRuntimeProvider` and a
 * `DashboardPagesProvider` around it.
 */
export const DashboardGrid = ({
  page,
  accentColor,
  spacing,
  isStale,
  overlay,
}: Props) => (
  <HudPanel
    columns={page.columns}
    rows={page.rows}
    accentColor={accentColor}
    spacing={spacing}
    isStale={isStale}
    overlay={overlay}
  >
    {page.widgets.map((widget) => (
      <WidgetHost key={widget.id} widget={widget} />
    ))}
  </HudPanel>
);
