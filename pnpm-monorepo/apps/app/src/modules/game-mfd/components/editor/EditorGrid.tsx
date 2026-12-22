"use client";

import {
  DASHBOARD_WIDGETS,
  parseDashboardWidget,
  type DashboardPage,
  type DashboardSpacing,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import {
  getCompactor,
  GridLayout,
  useContainerWidth,
  type EventCallback,
  type LayoutItem,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import { HudPanel } from "../hud/HudPanel";
import styles from "./editor.module.css";
import { EditorWidget } from "./EditorWidget";

/** The widgets stay on their places, and do not move onto another widget */
const COMPACTOR = getCompactor(null, false, true);

const NO_DISTANCE = [0, 0] as const;

const toLayoutItem = (widget: StoredDashboardWidget): LayoutItem => {
  const { id, x, y, width, height } = widget;
  const base = { i: id, x, y, w: width, h: height };

  // This release does not know the sizes of an unknown widget
  const parsedWidget = parseDashboardWidget(widget);
  if (!parsedWidget) return { ...base, isResizable: false };

  const { minimum, maximum } = DASHBOARD_WIDGETS[parsedWidget.type].sizes;
  return {
    ...base,
    minW: minimum.width,
    minH: minimum.height,
    maxW: maximum.width,
    maxH: maximum.height,
  };
};

interface Props {
  readonly page: DashboardPage;
  readonly spacing: DashboardSpacing;
  readonly selectedWidgetId: string | null;
  readonly onSelect: (widgetId: string | null) => void;
  readonly onChange: (widget: StoredDashboardWidget) => void;
  readonly onRemove: (widgetId: string) => void;
}

/** The page of a dashboard, with widgets that the user moves and resizes */
export const EditorGrid = ({
  page,
  spacing,
  selectedWidgetId,
  onSelect,
  onChange,
  onRemove,
}: Props) => {
  const { columns, rows, widgets } = page;
  // Without the measured width, the widgets move from the places of a default width to their own places
  const { width, containerRef, mounted } = useContainerWidth({
    measureBeforeMount: true,
  });

  const handleChangeEnd: EventCallback = (_layout, _oldItem, item) => {
    const widget = widgets.find(({ id }) => id === item?.i);
    if (!item || !widget) return;

    onChange({
      ...widget,
      x: item.x,
      y: item.y,
      width: item.w,
      height: item.h,
    });
  };

  return (
    <HudPanel columns={columns} rows={rows} spacing={spacing}>
      <div
        ref={containerRef}
        // The page fades in when the user opens it
        className="col-span-full row-span-full outline outline-(--hud-faint) transition-opacity duration-200 starting:opacity-0"
        onPointerDown={(event) => {
          const isWidget =
            event.target instanceof Element &&
            event.target.closest(".react-grid-item");
          if (!isWidget) onSelect(null);
        }}
      >
        {mounted && width > 0 && (
          <GridLayout
            className={clsx(styles.grid, "h-full!")}
            width={width}
            autoSize={false}
            layout={widgets.map(toLayoutItem)}
            compactor={COMPACTOR}
            gridConfig={{
              cols: columns,
              maxRows: rows,
              rowHeight: width / columns,
              margin: NO_DISTANCE,
              containerPadding: NO_DISTANCE,
            }}
            dragConfig={{ bounded: true }}
            onDragStop={handleChangeEnd}
            onResizeStop={handleChangeEnd}
          >
            {widgets.map((widget) => (
              // react-grid-layout adds its handles and its styles to this element
              <div
                key={widget.id}
                className={clsx("grid grid-cols-1 grid-rows-1", {
                  [styles.selected]: widget.id === selectedWidgetId,
                })}
              >
                <EditorWidget
                  page={page}
                  widget={widget}
                  isSelected={widget.id === selectedWidgetId}
                  onSelect={onSelect}
                  onChange={onChange}
                  onRemove={onRemove}
                />
              </div>
            ))}
          </GridLayout>
        )}
      </div>
    </HudPanel>
  );
};
