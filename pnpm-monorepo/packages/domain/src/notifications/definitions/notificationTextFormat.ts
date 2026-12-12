import { ORGANIZATION_TIMEZONE } from "../../timeZone.js";

export const DAY_FORMAT = new Intl.DateTimeFormat("de-DE", {
  timeZone: ORGANIZATION_TIMEZONE,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});

export const TIME_FORMAT = new Intl.DateTimeFormat("de-DE", {
  timeZone: ORGANIZATION_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
});

/** Example: "Di., 04.11. um 20:00 Uhr" */
export const formatDateTime = (isoDateTime: string) => {
  const date = new Date(isoDateTime);

  return `${DAY_FORMAT.format(date)} um ${TIME_FORMAT.format(date)} Uhr`;
};

export const UNKNOWN_CITIZEN = "Unbekannt";
