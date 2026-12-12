import {
  NOTIFICATION_DEFINITIONS,
  NotificationKind,
} from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import {
  BIRTHDAY_WORDINGS,
  buildNewYearWording,
  NEW_YEAR_WORDINGS,
  WELCOME_WORDINGS,
} from "./greetingWordings.js";

/** The first turn of the year the greeting goes out for */
const REAL_YEAR = 2027;

test.each([
  [NotificationKind.Birthday, BIRTHDAY_WORDINGS],
  [
    NotificationKind.NewYear,
    NEW_YEAR_WORDINGS.map((unused, index) =>
      buildNewYearWording(REAL_YEAR, index),
    ),
  ],
  [NotificationKind.Welcome, WELCOME_WORDINGS],
])(
  "the wordings of %s stay within the limits of the payload schema",
  (kind, wordings) => {
    const { schema } = NOTIFICATION_DEFINITIONS[kind].payload;

    for (const wording of wordings) {
      expect(schema.safeParse(wording).success).toBe(true);
    }
  },
);
