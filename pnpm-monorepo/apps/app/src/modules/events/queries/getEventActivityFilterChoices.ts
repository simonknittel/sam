import { toActivityFilterChoices } from "@/modules/activity/utils/activityListFilters";
import type { Event } from "@sam-monorepo/database/client";
import { cache } from "react";
import { EVENT_ACTIVITY_TYPE_CHOICES } from "../activity/eventActivityTypes";
import { getEventActivityActors } from "./getEventActivityActors";

/** For the sidebar and the table of the activity of an event */
export const getEventActivityFilterChoices = cache(
  async (eventId: Event["id"]) =>
    toActivityFilterChoices(
      EVENT_ACTIVITY_TYPE_CHOICES,
      await getEventActivityActors(eventId),
    ),
);
