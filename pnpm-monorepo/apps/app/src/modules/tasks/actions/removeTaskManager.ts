"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import { AccessItemKind, removeAccessManagers } from "@sam-monorepo/domain";
import * as z from "zod";
import { TASK_ERROR_TEXTS } from "../utils/taskErrorTexts";

const schema = z.object({
  task_id: idSchema,
  role_id: idSchema.optional(),
  citizen_id: idSchema.optional(),
});

/** The owner stays: the transfer of the owner changes it */
export const removeTaskManager = createUseCaseAction({
  name: "removeTaskManager",
  schema,
  useCase: (context, actor, input) =>
    changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.Task, id: input.task_id },
      ({ grants }) =>
        removeAccessManagers(grants, {
          roleIds: input.role_id ? [input.role_id] : [],
          citizenIds: input.citizen_id ? [input.citizen_id] : [],
        }),
    ),
  parseFormData: (formData) => ({
    task_id: formData.get("itemId"),
    role_id: formData.get("roleId") ?? undefined,
    citizen_id: formData.get("citizenId") ?? undefined,
  }),
  texts: TASK_ERROR_TEXTS,
  success: (t) => t("Common.successfullyDeleted"),
});
