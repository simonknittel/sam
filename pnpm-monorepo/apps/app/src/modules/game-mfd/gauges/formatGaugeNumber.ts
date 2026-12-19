import { GaugeUnit } from "@sam-monorepo/domain";
import { formatHudNumber, NO_VALUE_TEXT } from "../utils/formatHudNumber";

export interface FormattedNumber {
  readonly text: string;
  readonly unit: string | null;
}

const UNIT_TEXTS: Readonly<Record<GaugeUnit, string | null>> = {
  [GaugeUnit.Percent]: "%",
  [GaugeUnit.Degrees]: "°",
  [GaugeUnit.Celsius]: "°C",
  [GaugeUnit.StandardGravity]: "G",
  [GaugeUnit.BeatsPerMinute]: "BPM",
  [GaugeUnit.Hectopascals]: "hPa",
  [GaugeUnit.KilometersPerHour]: "km/h",
  [GaugeUnit.MetersPerSecond]: "m/s",
  [GaugeUnit.Meters]: "m",
  [GaugeUnit.KilogramsPerCubicMeter]: "kg/m³",
  // The clock format tells it
  [GaugeUnit.Seconds]: null,
  [GaugeUnit.Milliseconds]: "ms",
  // The labels of the frame rates tell it
  [GaugeUnit.FramesPerSecond]: null,
  [GaugeUnit.AlphaUec]: "aUEC",
};

/** From these distances, the larger unit shows one decimal */
const LARGE_DISTANCES = [
  { from: 1e9, divisor: 1e9, unit: "Gm" },
  { from: 1e6, divisor: 1e6, unit: "Mm" },
  { from: 1e4, divisor: 1e3, unit: "km" },
] as const;

const formatDistance = (meters: number): FormattedNumber => {
  const scale = LARGE_DISTANCES.find(({ from }) => Math.abs(meters) >= from);

  return scale
    ? { text: formatHudNumber(meters / scale.divisor, 1), unit: scale.unit }
    : { text: formatHudNumber(meters), unit: UNIT_TEXTS[GaugeUnit.Meters] };
};

/** For example "0:42", "12:05" or "1:02:33" */
export const formatClock = (totalSeconds: number) => {
  const rounded = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(rounded / 3_600);
  const minutes = Math.floor((rounded % 3_600) / 60);
  const seconds = String(rounded % 60).padStart(2, "0");

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${minutes}:${seconds}`;
};

/** Null as the value: the game does not give it */
export const formatGaugeNumber = (
  value: number | null,
  unit: GaugeUnit | null,
  fractionDigits = 0,
): FormattedNumber => {
  if (value === null) return { text: NO_VALUE_TEXT, unit: null };
  if (unit === GaugeUnit.Meters) return formatDistance(value);
  if (unit === GaugeUnit.Seconds)
    return { text: formatClock(value), unit: null };

  return {
    text: formatHudNumber(value, fractionDigits),
    unit: unit === null ? null : UNIT_TEXTS[unit],
  };
};
