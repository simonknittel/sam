import { formatClock } from "./formatGaugeNumber";

const MILLISECONDS_PER_SECOND = 1_000;

/** Without the seconds */
const TIME_LENGTH = 5;

/** Keeps the date in one line */
const NO_BREAK_SPACE = "\u00A0";

/** The moment and the time of SAM, both in milliseconds since the Unix epoch */
export type GaugeTimeFormatter = (time: number, now: number) => string | null;

/** For example "25:30" until the moment, and "0:00" after it */
export const formatTimeLeft: GaugeTimeFormatter = (time, now) =>
  formatClock((time - now) / MILLISECONDS_PER_SECOND);

/** For example "2:14" since the moment */
export const formatTimeSince: GaugeTimeFormatter = (time, now) =>
  formatClock((now - time) / MILLISECONDS_PER_SECOND);

/** For example "12 JAN 2954 08:53". Null for a moment that is not a date. */
export const formatUniverseTime: GaugeTimeFormatter = (time) => {
  const date = new Date(time);
  if (Number.isNaN(date.getTime())) return null;

  // For example "Sat, 12 Jan 2954 08:53:20 GMT"
  const [, day, month, year, clock] = date.toUTCString().split(" ");
  const dateText = [day, month.toUpperCase(), year].join(NO_BREAK_SPACE);
  return `${dateText} ${clock.slice(0, TIME_LENGTH)}`;
};
