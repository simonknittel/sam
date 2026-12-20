"use client";

import type {
  DashboardWidgetSize,
  DashboardWidgetType,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudKey } from "../components/hud/HudKey";
import { useDashboardPages } from "../runtime/DashboardPagesContext";
import type { WidgetOfType } from "./widgetDefinition";

type Widget = WidgetOfType<DashboardWidgetType.PageSwitcher>;

const isVertical = ({ width, height }: DashboardWidgetSize) => height > width;

/** One cell for each tab, in the direction of the tabs */
export const getPageSwitcherDesignSize = (
  widget: Widget,
): DashboardWidgetSize =>
  isVertical(widget)
    ? { width: 1, height: widget.page_ids.length }
    : { width: widget.page_ids.length, height: 1 };

interface Props {
  readonly widget: Widget;
}

/**
 * Tabs for the selected pages, and the switch of the automatic switching. The
 * only widget with two directions: a high one has its tabs below each other.
 */
export const PageSwitcherWidget = ({ widget }: Props) => {
  const { pages, currentPageId, openPage, isAutomatic, setIsAutomatic } =
    useDashboardPages();

  const tabs = widget.page_ids.flatMap((pageId) => {
    const page = pages.find(({ id }) => id === pageId);
    return page ? [page] : [];
  });

  return (
    <nav
      aria-label="Pages"
      className={clsx("flex min-w-0 flex-1", {
        "flex-col": isVertical(widget),
      })}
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
