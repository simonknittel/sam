import { env } from "./frequent-automations/setup"; // must be first

import {
  announceChangelogEntries,
  notifyWikiCitizenMentions,
  SCHEDULED_REMINDERS,
  sendBirthdayGreetings,
  sendDueReminders,
  sendNewYearGreetings,
} from "@sam-monorepo/application";
import { createLiveChangelog } from "@sam-monorepo/infrastructure";
import type { ScheduledHandler } from "aws-lambda";
import { createApplicationContext } from "./common/createApplicationContext";
import { createJobFactory } from "./common/createJob";
import { runJobsInIsolation } from "./common/runJobsInIsolation";

const LIVE_CHANGELOG_TIMEOUT_MILLISECONDS = 10_000;

const context = createApplicationContext({
  source: "frequent-automations",
  baseUrl: env.BASE_URL,
  publicUploadBaseUrl: env.PUBLIC_UPLOAD_BASE_URL,
  liveChangelog: createLiveChangelog({
    baseUrl: env.BASE_URL,
    requestTimeoutMilliseconds: LIVE_CHANGELOG_TIMEOUT_MILLISECONDS,
  }),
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
    // The last job: an app that does not answer must not delay the others
    changelogEntries: createJob(announceChangelogEntries),
  });
