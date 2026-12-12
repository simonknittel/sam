"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import { AccessItemKind, removeAccessManagers } from "@sam-monorepo/domain";
import * as z from "zod";
import { EVENT_ERROR_TEXTS } from "../utils/eventErrorTexts";

const schema = z.object({
  event_id: idSchema,
  role_id: idSchema.optional(),
  citizen_id: idSchema.optional(),
});

/** The owner stays: the transfer of the owner changes it */
export const removeEventManager = createUseCaseAction({
  name: "removeEventManager",
  schema,
  useCase: (context, actor, input) =>
    changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.Event, id: input.event_id },
      ({ grants }) =>
        removeAccessManagers(grants, {
          roleIds: input.role_id ? [input.role_id] : [],
          citizenIds: input.citizen_id ? [input.citizen_id] : [],
        }),
    ),
  parseFormData: (formData) => ({
    event_id: formData.get("itemId"),
    role_id: formData.get("roleId") ?? undefined,
    citizen_id: formData.get("citizenId") ?? undefined,
  }),
  texts: EVENT_ERROR_TEXTS,
  success: (t) => t("Common.successfullyDeleted"),
});
