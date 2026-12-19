"use client";

import type { AuecWalletTimeRange } from "@sam-monorepo/domain";
import { useState, type PointerEvent } from "react";
import { ReferenceArea, usePlotArea, useXAxisInverseScale } from "recharts";
import { CHART_COLORS } from "@/modules/common/components/chart/chartColors";

/** A shorter drag is a click */
const MINIMUM_SELECTION_PIXELS = 8;

const MINUTE_MILLISECONDS = 60 * 1000;

interface Selection {
  readonly startX: number;
  readonly endX: number;
}

interface Props {
  readonly onZoom: (range: AuecWalletTimeRange) => void;
}

/**
 * A drag with the mouse or a pen over the plot selects a time range. A touch
 * scrolls the page as usual: the presets and the date fields are the other
 * way to a range. The transparent area is above the line, and its pointer
 * events go up to the chart, thus the tooltip still follows the pointer.
 */
export const DragZoom = ({ onZoom }: Props) => {
  const plotArea = usePlotArea();
  const invertX = useXAxisInverseScale();
  const [selection, setSelection] = useState<Selection | null>(null);

  if (!plotArea || !invertX) return null;

  const getPlotX = (event: PointerEvent<SVGRectElement>) => {
    const svgLeft =
      event.currentTarget.ownerSVGElement?.getBoundingClientRect().left ?? 0;

    return Math.min(
      Math.max(event.clientX - svgLeft, plotArea.x),
      plotArea.x + plotArea.width,
    );
  };

  const toTime = (plotX: number) =>
    Math.round(Number(invertX(plotX)) / MINUTE_MILLISECONDS) *
    MINUTE_MILLISECONDS;

  const handlePointerDown = (event: PointerEvent<SVGRectElement>) => {
    if (event.pointerType === "touch" || event.button !== 0) return;

    event.currentTarget.setPointerCapture(event.pointerId);
    const plotX = getPlotX(event);
    setSelection({ startX: plotX, endX: plotX });
  };

  const handlePointerMove = (event: PointerEvent<SVGRectElement>) => {
    if (!selection) return;

    setSelection({ ...selection, endX: getPlotX(event) });
  };

  const handlePointerUp = () => {
    if (!selection) return;

    setSelection(null);
    const left = Math.min(selection.startX, selection.endX);
    const right = Math.max(selection.startX, selection.endX);
    if (right - left < MINIMUM_SELECTION_PIXELS) return;

    const start = toTime(left);
    const end = toTime(right);
    if (start < end) onZoom({ start: new Date(start), end: new Date(end) });
  };

  return (
    <>
      {selection && (
        <ReferenceArea
          x1={Number(invertX(Math.min(selection.startX, selection.endX)))}
          x2={Number(invertX(Math.max(selection.startX, selection.endX)))}
          fill={CHART_COLORS.selection}
          fillOpacity={0.1}
          stroke={CHART_COLORS.text}
          strokeOpacity={0.4}
        />
      )}

      <rect
        x={plotArea.x}
        y={plotArea.y}
        width={plotArea.width}
        height={plotArea.height}
        fill="transparent"
        className="cursor-crosshair"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setSelection(null)}
      />
    </>
  );
};
