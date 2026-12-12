"use server";

import { createUseCaseAction } from "@/modules/application";
import { changeAccessGrants, idSchema } from "@sam-monorepo/application";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  EVENT_TEMPLATE_ACCESS,
  mergeAccessGrants,
  toRoleAccessGrants,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { EVENT_TEMPLATE_ERROR_TEXTS } from "../utils/eventTemplateErrorTexts";

const roleIdsSchema = z
  .array(idSchema)
  .max(EVENT_TEMPLATE_ACCESS.maximumRoleGrants);

const schema = z.object({
  template_id: idSchema,
  view_role_ids: roleIdsSchema,
  edit_role_ids: roleIdsSchema,
  manage_role_ids: roleIdsSchema,
});

/**
 * The editor shows the grants of the roles. The other grants (citizens,
 * everyone) stay. A role in more than one list gets the highest level.
 */
export const updateEventTemplateRoleAccess = createUseCaseAction({
  name: "updateEventTemplateRoleAccess",
  schema,
  useCase: (context, actor, input) =>
    changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.EventTemplate, id: input.template_id },
      ({ grants }) => [
        ...grants.filter(
          ({ grantee }) => grantee.kind !== AccessGranteeKind.Role,
        ),
        ...mergeAccessGrants([
          ...toRoleAccessGrants(input.view_role_ids, AccessLevel.View),
          ...toRoleAccessGrants(input.edit_role_ids, AccessLevel.Edit),
          ...toRoleAccessGrants(input.manage_role_ids, AccessLevel.Manage),
        ]),
      ],
    ),
  parseFormData: (formData) => ({
    template_id: formData.get("templateId"),
    view_role_ids: formData.getAll("viewRoleId[]"),
    edit_role_ids: formData.getAll("editRoleId[]"),
    manage_role_ids: formData.getAll("manageRoleId[]"),
  }),
  texts: EVENT_TEMPLATE_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
