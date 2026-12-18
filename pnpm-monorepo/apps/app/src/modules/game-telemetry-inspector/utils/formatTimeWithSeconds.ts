import { ORGANIZATION_TIMEZONE } from "@sam-monorepo/domain";

/**
 * For example "18.12.2026, 15:43:12" in the time zone of the organization.
 * The game sends several frames each second, thus the time needs seconds.
 */
export const formatTimeWithSeconds = (date: Date) =>
  date.toLocaleString("de-DE", {
    timeZone: ORGANIZATION_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
