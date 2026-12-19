"use client";

import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import { HudArc } from "../components/hud/HudArc";
import { HudKey } from "../components/hud/HudKey";
import { HudSvgNumber } from "../components/hud/HudSvgNumber";
import styles from "../components/hud/hud.module.css";
import { useNumberGauge } from "../gauges/useGauge";
import { useDashboardRuntime } from "../runtime/DashboardRuntimeContext";
import { formatHudNumber } from "../utils/formatHudNumber";
import { clampPercent } from "../utils/hudGeometry";
import { HudIconName } from "../utils/hudIcons";
import type { VehicleData } from "./defineVehicleWidget";
import type { StateWidgetProps } from "./widgetDefinition";

const ARC_DEGREES = 130;

/** The end of the scale. The arc stays full above it. */
const MAXIMUM_G = 10;

const RESET_ACTION = "v_ifcs_reset_gmeter_max";
const MINIMUM_WIDTH_WITH_RESET = 2;

/** The G-force as an arc with a mark for the peak */
export const GMeterWidget = ({
  widget,
}: StateWidgetProps<DashboardWidgetType.GMeter, VehicleData>) => {
  const { pendingActionNames, requestAction } = useDashboardRuntime();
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

      {!widget.is_display_only && widget.width >= MINIMUM_WIDTH_WITH_RESET && (
        <div className="absolute right-1.5 bottom-1.5 flex h-9 w-10">
          <HudKey
            label="Reset the peak"
            icon={HudIconName.Reset}
            iconClassName="size-5"
            isPending={pendingActionNames.has(RESET_ACTION)}
            onPress={() => void requestAction(RESET_ACTION, null)}
          >
            {null}
          </HudKey>
        </div>
      )}
    </>
  );
};
