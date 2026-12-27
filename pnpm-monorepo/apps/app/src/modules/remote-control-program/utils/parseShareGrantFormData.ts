import { ShareGrantValidityKind } from "@sam-monorepo/application";
import { GrantOperation } from "@sam-monorepo/domain";
import {
  EXCLUDED_CITIZEN_IDS_FIELD_NAME,
  ShareGrantFormField,
  ValidityChoice,
} from "./shareGrantFormFields";

const parseValidity = (formData: FormData) => {
  const choice = formData.get(ShareGrantFormField.Validity);

  switch (choice) {
    case ValidityChoice.Custom:
      return {
        kind: ShareGrantValidityKind.Custom,
        starts_at: formData.get(ShareGrantFormField.StartsAt),
        ends_at: formData.get(ShareGrantFormField.EndsAt) || null,
      };

    case ValidityChoice.Unchanged:
      return { kind: ShareGrantValidityKind.Unchanged };

    // The schema of the use case refuses an unknown preset
    default:
      return { kind: ShareGrantValidityKind.Preset, preset: choice };
  }
};

/** The use cases read only the grantee fields of the kind, and only the fields of the operation */
export const parseShareGrantFormData = (formData: FormData) => {
  const operation = formData.get(ShareGrantFormField.Operation);

  return {
    // Only the change of a grant reads it
    grant_id: formData.get(ShareGrantFormField.GrantId),
    grantee: {
      kind: formData.get(ShareGrantFormField.GranteeKind),
      citizen_id: formData.get(ShareGrantFormField.CitizenId) ?? undefined,
      role_ids: formData.getAll(ShareGrantFormField.RoleIds),
      event_id: formData.get(ShareGrantFormField.EventId) ?? undefined,
      excluded_citizen_ids: formData.getAll(EXCLUDED_CITIZEN_IDS_FIELD_NAME),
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
