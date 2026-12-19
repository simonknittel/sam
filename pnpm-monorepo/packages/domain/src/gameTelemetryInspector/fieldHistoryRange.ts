import { LIVE_WINDOW_HOURS } from "../remoteControlProgram/grantAccess.js";
import { StateFieldKind } from "../remoteControlProgram/stateFields.js";

/** The time ranges of the history of a field in the Game Telemetry Inspector */
export enum FieldHistoryRange {
  OneHour = "one_hour",
  EightHours = "eight_hours",
  OneDay = "one_day",
  SevenDays = "seven_days",
}

const FIELD_HISTORY_RANGE_HOURS: Readonly<Record<FieldHistoryRange, number>> = {
  [FieldHistoryRange.OneHour]: 1,
  [FieldHistoryRange.EightHours]: 8,
  [FieldHistoryRange.OneDay]: 24,
  [FieldHistoryRange.SevenDays]: 7 * 24,
};

export const DEFAULT_FIELD_HISTORY_RANGE = FieldHistoryRange.EightHours;

export const getFieldHistoryRangeStart = (
  range: FieldHistoryRange,
  now: Date,
) =>
  new Date(now.getTime() - FIELD_HISTORY_RANGE_HOURS[range] * 60 * 60 * 1_000);

/** In the order of their lengths, for a viewer with or without older data */
export const listFieldHistoryRanges = (hasOlderAccess: boolean) =>
  Object.values(FieldHistoryRange).filter(
    (range) =>
      hasOlderAccess || FIELD_HISTORY_RANGE_HOURS[range] <= LIVE_WINDOW_HOURS,
  );

/** True for a field whose history is a graph, false for a list of changes */
export const isGraphFieldKind = (kind: StateFieldKind) => {
  switch (kind) {
    case StateFieldKind.Measurement:
    case StateFieldKind.Count:
      return true;

    case StateFieldKind.Code:
    case StateFieldKind.Flag:
    case StateFieldKind.Text:
    case StateFieldKind.Time:
    case StateFieldKind.Clock:
      return false;

    default:
      throw new Error(`Unknown field kind: ${kind satisfies never}`);
  }
};
