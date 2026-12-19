"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  GAME_MFD_DASHBOARD_ACCESS,
  removeOwnerGrants,
  toCitizenAccessGrants,
  toRoleAccessGrants,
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
          [
            ...(input.is_shared_with_everyone
              ? [
                  {
                    grantee: { kind: AccessGranteeKind.Everyone } as const,
                    level: AccessLevel.View,
                  },
                ]
              : []),
            ...toRoleAccessGrants(input.role_ids, AccessLevel.View),
            ...toCitizenAccessGrants(input.citizen_ids, AccessLevel.View),
          ],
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
