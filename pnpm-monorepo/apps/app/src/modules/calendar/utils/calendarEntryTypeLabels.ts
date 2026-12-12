import { APP_NAMES, AppId, CalendarEntryType } from "@sam-monorepo/domain";

export const CALENDAR_ENTRY_TYPE_LABELS: Record<CalendarEntryType, string> = {
  [CalendarEntryType.Event]: APP_NAMES[AppId.Events],
  [CalendarEntryType.Birthday]: "Geburtstage",
  [CalendarEntryType.TaskDeadline]: "Task-Fristen",
  [CalendarEntryType.SilcSalary]: "SILC-Gehalt",
  [CalendarEntryType.ProfitDistribution]: "SINcome-Phasen",
  [CalendarEntryType.PenaltyExpiry]: "Ablauf von Strafpunkten",
  [CalendarEntryType.Seasonal]: "Saisonale Events",
  [CalendarEntryType.GamePatch]: "Patches",
};
