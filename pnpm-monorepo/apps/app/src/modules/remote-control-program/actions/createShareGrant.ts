"use server";

import { ActionRefresh, createUseCaseAction } from "@/modules/application";
import {
  createShareGrantInputSchema,
  createShareGrant as createShareGrantUseCase,
  ShareGrantValidityKind,
} from "@sam-monorepo/application";
import { GrantOperation } from "@sam-monorepo/domain";
import { SHARE_GRANT_ERROR_TEXTS } from "../utils/remoteControlProgramErrorTexts";
import {
  CustomValidityChoice,
  ShareGrantFormField,
} from "../utils/shareGrantFormFields";
import { SHARE_GRANT_KIND_TEXTS } from "../utils/shareGrantKinds";

const parseValidity = (formData: FormData) =>
  formData.get(ShareGrantFormField.Validity) === CustomValidityChoice.Custom
    ? {
        kind: ShareGrantValidityKind.Custom,
        starts_at: formData.get(ShareGrantFormField.StartsAt),
        ends_at: formData.get(ShareGrantFormField.EndsAt) || null,
      }
    : {
        kind: ShareGrantValidityKind.Preset,
        preset: formData.get(ShareGrantFormField.Validity),
      };

/** The use case reads only the grantee field of the kind, and only the fields of the operation */
const parseShareGrantFormData = (formData: FormData) => {
  const operation = formData.get(ShareGrantFormField.Operation);

  return {
    grantee: {
      kind: formData.get(ShareGrantFormField.GranteeKind),
      citizen_id: formData.get(ShareGrantFormField.CitizenId) ?? undefined,
      role_ids: formData.getAll(ShareGrantFormField.RoleIds),
      event_id: formData.get(ShareGrantFormField.EventId) ?? undefined,
    },
    capability_ids: formData.getAll(ShareGrantFormField.CapabilityIds),
    // Only a grant for actions reads them
    action_names: formData.getAll(ShareGrantFormField.ActionNames),
    operation,
    // A history grant has no validity
    ...((operation === GrantOperation.Read ||
      operation === GrantOperation.Request) && {
      validity: parseValidity(formData),
    }),
  };
};

/** The client fetches the popover again after the action (see `useSharingPopoverAction()`) */
export const createShareGrant = createUseCaseAction({
  name: "createShareGrant",
  schema: createShareGrantInputSchema,
  useCase: createShareGrantUseCase,
  parseFormData: parseShareGrantFormData,
  texts: SHARE_GRANT_ERROR_TEXTS,
  refresh: ActionRefresh.Never,
  success: (_t, grant) => SHARE_GRANT_KIND_TEXTS[grant.operation].createdText,
});
