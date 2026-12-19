"use client";

import {
  GaugeFieldId,
  type DashboardWidgetType,
  type VehicleStatus,
} from "@sam-monorepo/domain";
import { HudArc } from "../components/hud/HudArc";
import { HudSvgNumber } from "../components/hud/HudSvgNumber";
import styles from "../components/hud/hud.module.css";
import { ActionKey } from "../controls/ActionKey";
import { useNumberGauge } from "../gauges/useGauge";
import { formatHudNumber } from "../utils/formatHudNumber";
import { clampPercent } from "../utils/hudGeometry";
import type { StateWidgetProps } from "./widgetDefinition";

const ARC_DEGREES = 130;

/** The end of the scale. The arc stays full above it. */
const MAXIMUM_G = 10;

/** The G-force as an arc with a mark for the peak */
export const GMeterWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.GMeter, VehicleStatus>) => {
  const force = useNumberGauge(GaugeFieldId.GForce);
  const peak = useNumberGauge(GaugeFieldId.GForcePeak);

  const toPercent = (value: number | null) =>
    value === null ? null : clampPercent((value / MAXIMUM_G) * 100);
  const peakPercent = toPercent(peak.value);

  return (
    <>
      <svg
        viewBox="0 0 200 176"
        className="min-h-0 w-full flex-1"
        role="img"
        aria-label="G-force"
      >
        <HudArc
          centerX={100}
          centerY={96}
          radius={84}
          startDegrees={-ARC_DEGREES}
          endDegrees={ARC_DEGREES}
          strokeWidth={14}
          percent={toPercent(force.value)}
          segments={10}
        />
        {peakPercent !== null && (
          <path
            className={styles.animated}
            d="M100 4V26"
            stroke="var(--hud-ink)"
            strokeWidth="4"
            style={{
              transformOrigin: "100px 96px",
              transform: `rotate(${-ARC_DEGREES + (peakPercent / 100) * 2 * ARC_DEGREES}deg)`,
            }}
          />
        )}
        <HudSvgNumber
          value={force.value}
          fractionDigits={1}
          x={100}
          y={112}
          fontSize={56}
        />
        <text
          x="100"
          y="150"
          fontSize="20"
          textAnchor="middle"
          className="text-(--hud-dim)"
        >
          PEAK {formatHudNumber(peak.value, 1)}
        </text>
      </svg>

      {!widget.is_display_only && (
        <div className="absolute right-1.5 bottom-1.5 flex h-9 w-10">
          <ActionKey
            actionName="v_ifcs_reset_gmeter_max"
            label="Reset the peak"
            iconClassName="size-5"
          >
            {null}
          </ActionKey>
        </div>
      )}
    </>
  );
};
