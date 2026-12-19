"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import {
  AccessItemKind,
  GAME_MFD_DASHBOARD_ACCESS,
  removeOwnerGrants,
  toViewAccessGrants,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { GAME_MFD_ERROR_TEXTS } from "../utils/gameMfdErrorTexts";

const schema = z.object({
  dashboard_id: idSchema,
  is_shared_with_everyone: z.boolean(),
  role_ids: z.array(idSchema).max(GAME_MFD_DASHBOARD_ACCESS.maximumRoleGrants),
  citizen_ids: z
    .array(idSchema)
    .max(GAME_MFD_DASHBOARD_ACCESS.maximumCitizenGrants),
});

/** The form sends all grants of the dashboard. The only level is View. */
export const updateGameMfdDashboardAccess = createUseCaseAction({
  name: "updateGameMfdDashboardAccess",
  schema,
  useCase: (context, actor, input) =>
    changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.GameMfdDashboard, id: input.dashboard_id },
      ({ ownerId }) =>
        removeOwnerGrants(
          toViewAccessGrants({
            isEveryone: input.is_shared_with_everyone,
            roleIds: input.role_ids,
            citizenIds: input.citizen_ids,
          }),
          ownerId,
        ),
    ),
  parseFormData: (formData) => ({
    dashboard_id: formData.get("dashboardId"),
    is_shared_with_everyone: formData.get("isSharedWithEveryone") === "true",
    role_ids: formData.getAll("roleId[]"),
    citizen_ids: formData.getAll("citizenId[]"),
  }),
  texts: GAME_MFD_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
