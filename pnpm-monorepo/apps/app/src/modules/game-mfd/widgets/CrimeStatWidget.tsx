"use client";

import {
  DASHBOARD_WIDGETS,
  DashboardWidgetType,
  GaugeFieldId,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { HudIcon } from "../components/hud/HudIcon";
import { HudLabel } from "../components/hud/HudLabel";
import { TONE_CLASS_NAMES } from "../components/hud/toneClassNames";
import { useNumberGauge } from "../gauges/useGauge";
import { HudIconName } from "../utils/hudIcons";
import type { VitalsData } from "./defineVitalsWidget";

const TITLE = DASHBOARD_WIDGETS[DashboardWidgetType.CrimeStat].name;

const MINIMUM_HIGH_LEVEL = 4;

/** The words of the official Stream Deck plugin of the game */
const getLevelText = (level: number) => {
  if (level <= 0) return "CLEAN";
  return level < MINIMUM_HIGH_LEVEL ? "WANTED" : "HIGH";
};

interface Props {
  readonly data: VitalsData;
}

/** The emblem of the game, with the level in its disc */
export const CrimeStatWidget = ({
  data: {
    vitals: { crime_stat: level },
  },
}: Props) => {
  const { tone } = useNumberGauge(GaugeFieldId.CrimeStat);

  return (
    <div
      className={clsx(
        TONE_CLASS_NAMES[tone],
        "flex min-h-0 flex-1 items-center gap-4",
      )}
      role="img"
      aria-label={`CrimeStat ${level}`}
    >
      <svg viewBox="0 0 64 64" className="size-17 max-h-full shrink-0">
        <HudIcon
          name={HudIconName.CrimeStat}
          className="size-full text-(--tone)"
        />
        {/* In the center of the disc of the icon */}
        <text
          x="32.4"
          y="44"
          fontSize="22"
          fontWeight="600"
          textAnchor="middle"
        >
          {level}
        </text>
      </svg>

      <div className="flex min-w-0 flex-col gap-1">
        <HudLabel className="truncate text-sm" title={TITLE}>
          {TITLE}
        </HudLabel>
        <span className="truncate text-2xl font-medium text-(--tone-ink)">
          {getLevelText(level)}
        </span>
      </div>
    </div>
  );
};
