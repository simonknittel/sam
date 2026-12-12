import {
  CALENDAR_ENTRY_TYPES,
  getSettingFamilyKey,
  SettingFamily,
  type CalendarEntryType,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  selectSwitchedOffSettings,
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
 * citizen cannot save switches, thus each type is switched on.
 */
export const findOwnCalendarEntryTypeSettings = async (
  context: ApplicationContext,
  actor: Actor,
): Promise<CalendarEntryTypeSetting[]> => {
  const readableTypes = CALENDAR_ENTRY_TYPES.filter((type) =>
    CALENDAR_ENTRY_COLLECTORS[type].canRead(actor),
  );

  const citizen = actor.citizen
    ? await context.prisma.citizen.findUnique({
        where: { id: actor.citizen.id },
        select: {
          settings: selectSwitchedOffSettings(SettingFamily.CalendarEntryType),
        },
      })
    : null;
  const switchedOffTypes = new Set(
    toSwitchedOffMembers(
      SettingFamily.CalendarEntryType,
      citizen?.settings ?? [],
    ),
  );

  return readableTypes.map((type) => ({
    type,
    key: getSettingFamilyKey(SettingFamily.CalendarEntryType, type),
    enabled: !switchedOffTypes.has(type),
  }));
};
