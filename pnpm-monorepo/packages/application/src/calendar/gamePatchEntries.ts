import {
  CalendarEntryType,
  getLocalDate,
  ORGANIZATION_TIMEZONE,
} from "@sam-monorepo/domain";
import { GAME_PATCH_SELECT } from "../gamePatches/gamePatchOutput.js";
import type {
  CalendarEntryCollector,
  GamePatchCalendarEntry,
} from "./calendarEntry.js";

/** Each actor sees them, like in `listGamePatches()` */
export const gamePatchEntryCollector: CalendarEntryCollector<GamePatchCalendarEntry> =
  {
    canRead: () => true,
    collect: async (context, actor, { from, until }) => {
      const patches = await context.prisma.gamePatch.findMany({
        where: { releasedAt: { gte: from, lt: until } },
        select: GAME_PATCH_SELECT,
      });

      return patches.map(({ id, version, name, releasedAt, isWipe }) => ({
        type: CalendarEntryType.GamePatch,
        key: `game_patch:${id}`,
        date: getLocalDate(releasedAt, ORGANIZATION_TIMEZONE),
        time: releasedAt,
        href: null,
        version,
        name,
        isWipe,
      }));
    },
  };
