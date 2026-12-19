"use client";

import {
  DASHBOARD_WIDGETS,
  parseDashboardWidget,
  type DashboardPage,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import type { KeyboardEvent } from "react";
import { WidgetBody } from "../../widgets/WidgetHost";
import { HudTile } from "../hud/HudTile";
import { isPlaceFree } from "./documentChanges";
import { getWidgetName } from "./widgetNames";

const KEY_OFFSETS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const hasAllowedSize = (widget: StoredDashboardWidget) => {
  const parsedWidget = parseDashboardWidget(widget);
  if (!parsedWidget) return false;

  const { minimum, maximum } = DASHBOARD_WIDGETS[parsedWidget.type].sizes;
  return (
    widget.width >= minimum.width &&
    widget.width <= maximum.width &&
    widget.height >= minimum.height &&
    widget.height <= maximum.height
  );
};

interface Props {
  readonly page: DashboardPage;
  readonly widget: StoredDashboardWidget;
  readonly isSelected: boolean;
  readonly onSelect: (widgetId: string) => void;
  readonly onChange: (widget: StoredDashboardWidget) => void;
  readonly onRemove: (widgetId: string) => void;
}

/**
 * The widget with a button above it, which selects it. The widget itself gets
 * no press. The arrow keys move the widget, with Shift they change its size.
 */
export const EditorWidget = ({
  page,
  widget,
  isSelected,
  onSelect,
  onChange,
  onRemove,
}: Props) => {
  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove(widget.id);
      return;
    }

    const offset = KEY_OFFSETS[event.key];
    if (!offset) return;

    // The page does not scroll
    event.preventDefault();
    const [x, y] = offset;
    const changedWidget = event.shiftKey
      ? { ...widget, width: widget.width + x, height: widget.height + y }
      : { ...widget, x: widget.x + x, y: widget.y + y };

    if (event.shiftKey && !hasAllowedSize(changedWidget)) return;
    if (isPlaceFree(page, changedWidget, widget.id)) onChange(changedWidget);
  };

  return (
    <HudTile x={0} y={0} width={1} height={1}>
      <div className="flex min-h-0 min-w-0 flex-1" inert>
        <WidgetBody widget={widget} />
      </div>

      <button
        type="button"
        aria-label={getWidgetName(widget)}
        aria-pressed={isSelected}
        // A touch gives no click, because react-grid-layout handles it
        onPointerDown={() => onSelect(widget.id)}
        onClick={() => onSelect(widget.id)}
        onKeyDown={handleKeyDown}
        className={clsx(
          "absolute inset-0 cursor-grab outline-offset-1 focus-visible:outline-2 focus-visible:outline-(--hud-ink) active:cursor-grabbing",
          isSelected
            ? "bg-(--hud-accent)/10 outline-2 outline-(--hud-ink)"
            : "hover:bg-(--hud-accent)/10 hover:outline hover:outline-(--hud-accent)",
        )}
      />
    </HudTile>
  );
};
