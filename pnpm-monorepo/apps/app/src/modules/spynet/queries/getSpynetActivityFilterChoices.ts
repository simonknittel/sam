import { toActivityFilterChoices } from "@/modules/activity/utils/activityListFilters";
import { cache } from "react";
import { SPYNET_ACTIVITY_TYPE_CHOICES } from "../utils/spynetActivityTypeChoices";
import { getSpynetActivityActors } from "./getSpynetActivityActors";

/** For the sidebar and the table of the activity of the Spynet */
export const getSpynetActivityFilterChoices = cache(async () =>
  toActivityFilterChoices(
    SPYNET_ACTIVITY_TYPE_CHOICES,
    await getSpynetActivityActors(),
  ),
);
