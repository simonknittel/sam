"use client";

import {
  getLifeState,
  LifeState,
} from "@/modules/events/utils/lineupLiveStatus";
import { GaugeFieldId, type DashboardWidgetType } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useId, type CSSProperties } from "react";
import { HudIcon } from "../components/hud/HudIcon";
import { HudLamp, HudLampLevel } from "../components/hud/HudLamp";
import styles from "../components/hud/hud.module.css";
import { TONE_CLASS_NAMES } from "../components/hud/toneClassNames";
import { GaugeBarRow } from "../gauges/GaugeBarRow";
import { GaugeReadout } from "../gauges/GaugeReadout";
import { useNumberGauge } from "../gauges/useGauge";
import { clampPercent } from "../utils/hudGeometry";
import { HudIconName } from "../utils/hudIcons";
import type { VitalsData } from "./defineVitalsWidget";
import type { StateWidgetProps } from "./widgetDefinition";

/** A smaller widget has no space for the body next to the values */
const MINIMUM_WIDTH_WITH_BODY = 4;

/** A smaller widget has no space for the line next to the numbers */
const MINIMUM_WIDTH_WITH_PULSE_LINE = 5;

export const VitalsWidget = ({
  widget,
  data: { vitals, status },
}: StateWidgetProps<DashboardWidgetType.Vitals, VitalsData>) => {
  const lifeState = getLifeState(status.last_life_event);
  const hasBody = widget.width >= MINIMUM_WIDTH_WITH_BODY;

  return (
    <div className="flex min-h-0 flex-1 gap-6">
      {hasBody && (
        <div className="relative flex w-[36%] shrink-0">
          <BodyFigure />
          <LifeStateLamp
            lifeState={lifeState}
            className="absolute inset-x-0 bottom-0 py-1 text-base"
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col justify-between">
        {!hasBody && (
          <LifeStateLamp lifeState={lifeState} className="text-sm" />
        )}
        <GaugeBarRow fieldId={GaugeFieldId.Health} />
        <GaugeBarRow fieldId={GaugeFieldId.Oxygen} />
        <GaugeBarRow fieldId={GaugeFieldId.Hunger} />
        <GaugeBarRow fieldId={GaugeFieldId.Thirst} />

        <div className="flex items-center justify-between border-t border-(--hud-track) pt-3">
          <div className="flex min-w-0 items-center gap-2.5">
            {widget.width >= MINIMUM_WIDTH_WITH_PULSE_LINE && (
              <PulseLine beatsPerMinute={vitals.heart_rate} />
            )}
            <GaugeReadout fieldId={GaugeFieldId.HeartRate} />
          </div>
          <GaugeReadout
            fieldId={GaugeFieldId.BodyTemperature}
            className="items-end"
          />
        </div>
      </div>
    </div>
  );
};

interface LifeStateLampProps {
  readonly lifeState: LifeState;
  readonly className: string;
}

/** Only a warning: a living player has no lamp */
const LifeStateLamp = ({ lifeState, className }: LifeStateLampProps) =>
  lifeState === LifeState.Alive ? null : (
    <HudLamp level={HudLampLevel.Warning} className={className}>
      {lifeState === LifeState.Dead ? "DEAD" : "DOWNED"}
    </HudLamp>
  );

const FIGURE_HEIGHT = 250;
const SCAN_LINES = Array.from({ length: 22 }, (_, index) => 6 + index * 11.4);

/** The health fills the body from the feet */
const BodyFigure = () => {
  const { percent, tone } = useNumberGauge(GaugeFieldId.Health);
  const clipId = useId();
  const emptyPart = 1 - clampPercent(percent) / 100;

  return (
    <svg
      viewBox={`0 0 120 ${FIGURE_HEIGHT}`}
      className={clsx(TONE_CLASS_NAMES[tone], "size-full")}
      aria-hidden
    >
      <defs>
        <clipPath id={clipId}>
          <rect
            className={styles.animated}
            width="120"
            height={FIGURE_HEIGHT}
            style={{ transform: `translateY(${FIGURE_HEIGHT * emptyPart}px)` }}
          />
        </clipPath>
      </defs>

      {/* The icon is square, and the body is only in its center */}
      <svg x="-67" y="-2" width="254" height="254" overflow="visible">
        <HudIcon name={HudIconName.Body} className="text-(--hud-track)" />
      </svg>
      <g clipPath={`url(#${clipId})`}>
        <svg x="-67" y="-2" width="254" height="254" overflow="visible">
          <HudIcon name={HudIconName.Body} className="text-(--tone)" />
        </svg>
      </g>

      {SCAN_LINES.map((y) => (
        <path
          key={y}
          d={`M0 ${y}H120`}
          stroke="var(--hud-surface)"
          strokeWidth="2"
        />
      ))}
    </svg>
  );
};

const PULSE_PATH =
  "M0 28H34L40 20 46 28H52L58 4 66 48 72 28H82L89 18 96 28H120";

const SECONDS_OF_TWO_BEATS = 120;

/** In small steps, else each change of the pulse restarts the animation */
const PULSE_STEP = 10;

interface PulseLineProps {
  readonly beatsPerMinute: number;
}

const PulseLine = ({ beatsPerMinute }: PulseLineProps) => {
  const steppedPulse = Math.max(
    Math.round(beatsPerMinute / PULSE_STEP) * PULSE_STEP,
    PULSE_STEP,
  );

  return (
    <svg
      viewBox="0 0 120 50"
      className="w-20 min-w-0 shrink"
      fill="none"
      aria-hidden
    >
      <path d={PULSE_PATH} stroke="var(--hud-line)" strokeWidth="2" />
      <path
        className={styles.pulse}
        d={PULSE_PATH}
        pathLength="100"
        stroke="var(--hud-accent)"
        strokeWidth="4"
        strokeLinejoin="round"
        style={
          {
            animationDuration: `${SECONDS_OF_TWO_BEATS / steppedPulse}s`,
          } satisfies CSSProperties
        }
      />
    </svg>
  );
};
