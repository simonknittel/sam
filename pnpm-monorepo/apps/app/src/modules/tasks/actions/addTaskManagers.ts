"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import {
  AccessItemKind,
  addAccessManagers,
  TASK_ACCESS,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { TASK_ERROR_TEXTS } from "../utils/taskErrorTexts";

const schema = z.object({
  task_id: idSchema,
  role_ids: z.array(idSchema).max(TASK_ACCESS.maximumRoleGrants),
  citizen_ids: z.array(idSchema).max(TASK_ACCESS.maximumCitizenGrants),
});

/** The owner manages the task already: a grant would add nothing */
export const addTaskManagers = createUseCaseAction({
  name: "addTaskManagers",
  schema,
  useCase: (context, actor, input) =>
    changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.Task, id: input.task_id },
      ({ grants, ownerId }) =>
        addAccessManagers(grants, {
          roleIds: input.role_ids,
          citizenIds: input.citizen_ids.filter(
            (citizenId) => citizenId !== ownerId,
          ),
        }),
    ),
  parseFormData: (formData) => ({
    task_id: formData.get("itemId"),
    role_ids: formData.getAll("managerRoleId[]"),
    citizen_ids: formData.getAll("managerCitizenId[]"),
  }),
  texts: TASK_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
