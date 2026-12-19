"use client";

import { HudIcon } from "../components/hud/HudIcon";
import { HudIconName } from "../utils/hudIcons";
import type { VitalsData } from "./defineVitalsWidget";

const LEVELS = [1, 2, 3, 4, 5] as const;

interface Props {
  readonly data: VitalsData;
}

export const CrimeStatWidget = ({ data: { vitals } }: Props) => (
  <div
    className="flex min-h-0 flex-1 items-center justify-between"
    role="img"
    aria-label={`CrimeStat ${vitals.crime_stat}`}
  >
    {LEVELS.map((level) => (
      <HudIcon
        key={level}
        name={HudIconName.CrimeStat}
        className={
          level <= vitals.crime_stat
            ? "h-full max-h-11 min-w-0 text-(--hud-warning)"
            : "h-full max-h-11 min-w-0 text-(--hud-track)"
        }
      />
    ))}
  </div>
);
