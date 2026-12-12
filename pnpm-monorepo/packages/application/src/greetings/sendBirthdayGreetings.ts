import {
  ACTIVE_CITIZEN_WHERE,
  AuditEventType,
  NotificationKind,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { shouldGreetOnBirthday } from "./birthdayGreetingRule.js";
import {
  greetCitizens,
  GreetingMarkerField,
  type GreetingRunOutput,
} from "./greetCitizens.js";

/** See `maximumPerRun` of `greetCitizens()` */
const MAXIMUM_BIRTHDAY_GREETINGS_PER_RUN = 100;

export const sendBirthdayGreetings = (
  context: ApplicationContext,
): Promise<GreetingRunOutput> =>
  withSpan(context, "sendBirthdayGreetings", async () => {
    return greetCitizens(context, {
      candidates: await context.prisma.citizen.findMany({
        where: {
          ...ACTIVE_CITIZEN_WHERE,
          birthdayDay: { not: null },
          birthdayMonth: { not: null },
        },
        select: {
          id: true,
          timezone: true,
          birthdayDay: true,
          birthdayMonth: true,
          birthdayGreetingSentAt: true,
        },
      }),
      maximumPerRun: MAXIMUM_BIRTHDAY_GREETINGS_PER_RUN,
      shouldGreet: shouldGreetOnBirthday,
      markerField: GreetingMarkerField.Birthday,
      toNotification: (citizen) => ({
        type: NotificationKind.Birthday,
        payload: { citizenId: citizen.id },
      }),
      auditType: AuditEventType.BIRTHDAY_GREETINGS_SENT,
    });
  });
