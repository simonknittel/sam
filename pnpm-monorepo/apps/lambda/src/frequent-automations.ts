import { env } from "./frequent-automations/setup"; // must be first

import {
  notifyWikiCitizenMentions,
  SCHEDULED_REMINDERS,
  sendBirthdayGreetings,
  sendDueReminders,
  sendNewYearGreetings,
} from "@sam-monorepo/application";
import type { ScheduledHandler } from "aws-lambda";
import { createApplicationContext } from "./common/createApplicationContext";
import { createJobFactory } from "./common/createJob";
import { runJobsInIsolation } from "./common/runJobsInIsolation";

const context = createApplicationContext({
  source: "frequent-automations",
  baseUrl: env.BASE_URL,
  publicUploadBaseUrl: env.PUBLIC_UPLOAD_BASE_URL,
});

const createJob = createJobFactory(context);

export const handler: ScheduledHandler = async () =>
  runJobsInIsolation({
    // The keys of the reminders name their jobs, for example
    // "reminder:event_starting"
    ...Object.fromEntries(
      SCHEDULED_REMINDERS.map((reminder) => [
        `reminder:${reminder.key}`,
        createJob((jobContext) => sendDueReminders(jobContext, reminder)),
      ]),
    ),
    wikiCitizenMentioned: createJob(notifyWikiCitizenMentions),
    birthdayGreetings: createJob(sendBirthdayGreetings),
    newYearGreetings: createJob(sendNewYearGreetings),
  });
