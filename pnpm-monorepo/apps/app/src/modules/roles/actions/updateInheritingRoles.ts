"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateInheritingRolesInputSchema,
  updateInheritingRoles as updateInheritingRolesUseCase,
} from "@sam-monorepo/application";
import { getRoleErrorTexts } from "../utils/roleErrorTexts";

export const updateInheritingRoles = createUseCaseAction({
  name: "updateInheritingRoles",
  schema: updateInheritingRolesInputSchema,
  useCase: updateInheritingRolesUseCase,
  parseFormData: (formData) => ({
    role_id: formData.get("id"),
    inheriting_role_ids: formData.getAll("roles"),
  }),
  texts: getRoleErrorTexts,
  success: (t) => t("Common.successfullySaved"),
});
