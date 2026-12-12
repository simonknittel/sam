"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  changeAccessGrants,
  EventErrorMessage,
  idSchema,
  replaceEventViewGrants,
  ValidationError,
} from "@sam-monorepo/application";
import { EventVisibility } from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  EVENT_MAX_VISIBILITY_ROLES,
  getAccessManagers,
  mapEventVisibilityToGrants,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

const schema = z.object({
  event_id: idSchema,
  visibility: z.enum(EventVisibility),
  visibility_role_ids: z.array(idSchema).max(EVENT_MAX_VISIBILITY_ROLES),
});

/**
 * The visibility replaces the View grants. The Manage grants stay: the
 * managers field changes them. A restricted event needs a role that sees it.
 * A manager role also sees the event, but the field does not show it (see
 * `getEventVisibilityRoleIds()`), thus it counts too.
 */
export const updateEventVisibility = createUseCaseAction({
  name: "updateEventVisibility",
  schema,
  useCase: (context, actor, input) => {
    const roleIds =
      input.visibility === EventVisibility.RESTRICTED
        ? input.visibility_role_ids
        : [];

    return changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.Event, id: input.event_id },
      ({ grants }) => {
        if (
          input.visibility === EventVisibility.RESTRICTED &&
          roleIds.length <= 0 &&
          getAccessManagers(grants).roleIds.length <= 0
        )
          throw new ValidationError(EventErrorMessage.NoVisibilityRole);

        return replaceEventViewGrants(
          grants,
          mapEventVisibilityToGrants(input.visibility, roleIds),
        );
      },
    );
  },
  parseFormData: (formData) => ({
    event_id: formData.get("eventId"),
    visibility: formData.get("visibility"),
    visibility_role_ids: formData.getAll("visibilityRole[]"),
  }),
  texts: EVENT_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
