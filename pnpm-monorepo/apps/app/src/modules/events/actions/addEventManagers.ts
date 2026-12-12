"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import {
  AccessItemKind,
  addAccessManagers,
  EVENT_ACCESS,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

const schema = z.object({
  event_id: idSchema,
  role_ids: z.array(idSchema).max(EVENT_ACCESS.maximumRoleGrants),
  citizen_ids: z.array(idSchema).max(EVENT_ACCESS.maximumCitizenGrants),
});

/** The owner manages the event already: a grant would add nothing */
export const addEventManagers = createUseCaseAction({
  name: "addEventManagers",
  schema,
  useCase: (context, actor, input) =>
    changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.Event, id: input.event_id },
      ({ grants, ownerId }) =>
        addAccessManagers(grants, {
          roleIds: input.role_ids,
          citizenIds: input.citizen_ids.filter(
            (citizenId) => citizenId !== ownerId,
          ),
        }),
    ),
  parseFormData: (formData) => ({
    event_id: formData.get("itemId"),
    role_ids: formData.getAll("managerRoleId[]"),
    citizen_ids: formData.getAll("managerCitizenId[]"),
  }),
  texts: EVENT_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
