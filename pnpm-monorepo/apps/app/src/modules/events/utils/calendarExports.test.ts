/**
 * The results must not depend on the time zone of the system. Run this
 * suite with the environment variable TZ set to different zones.
 */
import { describe, expect, test, vi } from "vitest";
import type { CalendarExportEvent } from "./calendarExportEvent";
import { getGoogleCalendarUrl } from "./getGoogleCalendarUrl";
import { getIcsFile } from "./getIcsFile";
import { getOutlookUrl } from "./getOutlookUrl";

vi.mock("server-only", () => ({}));

const ICS_DATA_URL_PREFIX = "data:text/calendar;charset=utf-8,";

const SUMMER_EVENT: CalendarExportEvent = {
  name: "Polaris-Einsatz",
  startTime: new Date("2026-09-04T12:30:00Z"),
  endTime: new Date("2026-09-04T15:00:00Z"),
  description: "**Treffpunkt** am Hangar",
  location: "Stanton",
};

const EVENT_WITHOUT_END: CalendarExportEvent = {
  name: "Polaris-Einsatz",
  startTime: new Date("2026-12-04T18:30:00Z"),
  endTime: null,
  description: null,
  location: null,
};

const readIcsFile = (event: CalendarExportEvent) =>
  decodeURIComponent(getIcsFile(event).slice(ICS_DATA_URL_PREFIX.length));

describe("getIcsFile", () => {
  test("writes the start and the end in UTC", () => {
    const file = readIcsFile(SUMMER_EVENT);

    expect(file).toContain("SUMMARY:Polaris-Einsatz\r\n");
    expect(file).toContain(
      "DTSTART:20260904T123000Z\r\nDTEND:20260904T150000Z\r\n",
    );
    expect(file).toContain("DESCRIPTION:Treffpunkt am Hangar\r\n");
    expect(file).toContain("LOCATION:Stanton\r\n");
  });

  test("ends an event without an end at its start", () => {
    const file = readIcsFile(EVENT_WITHOUT_END);

    expect(file).toContain(
      "DTSTART:20261204T183000Z\r\nDTEND:20261204T183000Z\r\n",
    );
    expect(file).not.toContain("DESCRIPTION:");
    expect(file).not.toContain("LOCATION:");
  });
});

describe("getGoogleCalendarUrl", () => {
  test("gives the dates in the basic format in UTC", () => {
    expect(getGoogleCalendarUrl(SUMMER_EVENT)).toBe(
      "https://calendar.google.com/calendar/render?action=TEMPLATE&text=Polaris-Einsatz&dates=20260904T123000Z%2F20260904T150000Z&ctz=UTC&details=Treffpunkt+am+Hangar&location=Stanton",
    );
  });

  test("ends an event without an end at its start", () => {
    expect(getGoogleCalendarUrl(EVENT_WITHOUT_END)).toBe(
      "https://calendar.google.com/calendar/render?action=TEMPLATE&text=Polaris-Einsatz&dates=20261204T183000Z%2F20261204T183000Z&ctz=UTC",
    );
  });
});

describe("getOutlookUrl", () => {
  test("gives the exact start and end in UTC", () => {
    expect(getOutlookUrl(SUMMER_EVENT)).toBe(
      "https://outlook.live.com/calendar/deeplink/compose?subject=Polaris-Einsatz&startdt=2026-09-04T12%3A30%3A00Z&enddt=2026-09-04T15%3A00%3A00Z&body=Treffpunkt+am+Hangar&location=Stanton",
    );
  });
});
