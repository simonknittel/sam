"use client";

import type { DashboardWidgetType } from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudKey } from "../components/hud/HudKey";
import { useDashboardPages } from "../runtime/DashboardPagesContext";
import type { WidgetOfType } from "./widgetDefinition";

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.PageSwitcher>;
}

/** Tabs for the selected pages, and the switch of the automatic switching */
export const PageSwitcherWidget = ({ widget }: Props) => {
  const { pages, currentPageId, openPage, isAutomatic, setIsAutomatic } =
    useDashboardPages();

  const tabs = widget.page_ids.flatMap((pageId) => {
    const page = pages.find(({ id }) => id === pageId);
    return page ? [page] : [];
  });
  const isVertical = widget.height > widget.width;

  return (
    <nav
      aria-label="Pages"
      className={clsx("flex min-w-0 flex-1", { "flex-col": isVertical })}
      // The same distance as between two tiles
      style={{ gap: "calc(var(--hud-gap) * 2)" }}
    >
      {tabs.map((page) => (
        <HudKey
          key={page.id}
          label={page.name}
          isOn={page.id === currentPageId}
          onPress={() => openPage(page.id)}
        />
      ))}

      {isAutomatic !== null && (
        <HudKey
          label="AUTO"
          title="Opens the page of the situation automatically"
          isOn={isAutomatic}
          onPress={() => setIsAutomatic(!isAutomatic)}
        />
      )}
    </nav>
  );
};
