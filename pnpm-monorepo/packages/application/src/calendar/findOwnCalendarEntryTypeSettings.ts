import {
  CALENDAR_ENTRY_TYPES,
  getSettingFamilyKey,
  SettingFamily,
  type CalendarEntryType,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  getSwitchedOffSettingsWhere,
  toSwitchedOffMembers,
} from "../settings/readSettings.js";
import { CALENDAR_ENTRY_COLLECTORS } from "./calendarEntryCollectors.js";

export interface CalendarEntryTypeSetting {
  readonly type: CalendarEntryType;
  /** The key of the switch (`SettingFamily.CalendarEntryType`) */
  readonly key: string;
  readonly enabled: boolean;
}

/**
 * The types that the actor can read with their switches. An actor without a
 * citizen has no rows and cannot create any, thus each type is switched on.
 */
export const findOwnCalendarEntryTypeSettings = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<CalendarEntryTypeSetting[]> => {
  const readableTypes = CALENDAR_ENTRY_TYPES.filter((type) =>
    CALENDAR_ENTRY_COLLECTORS[type].canRead(actor),
  );

  const citizenId = actor.citizen?.id;
  const switchedOffRows = citizenId
    ? await context.prisma.setting.findMany({
        where: {
          citizenId,
          ...getSwitchedOffSettingsWhere(SettingFamily.CalendarEntryType),
        },
        select: { key: true },
      })
    : [];
  const switchedOffTypes = new Set(
    toSwitchedOffMembers(SettingFamily.CalendarEntryType, switchedOffRows),
  );

  return readableTypes.map((type) => ({
    type,
    key: getSettingFamilyKey(SettingFamily.CalendarEntryType, type),
    enabled: !switchedOffTypes.has(type),
  }));
};
