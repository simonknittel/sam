"use client";

import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { Select } from "@/modules/common/components/form/Select";
import { TextInput } from "@/modules/common/components/form/TextInput";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import {
  ConfirmationStatus,
  OrganizationMembershipType,
  OrganizationMembershipVisibility,
} from "@sam-monorepo/database/browser";
import { useId } from "react";
import { FaPlus } from "react-icons/fa";
import { createOrganizationMembership } from "../actions/createOrganizationMembership";

type Props = {
  readonly className?: string;
  readonly showConfirmButton?: boolean;
} &
  /** On an organization's page the citizen is entered in the modal */
  (
    | { readonly organizationId: string; readonly citizenId?: never }
    /** On a citizen's page the organization is entered in the modal */
    | { readonly organizationId?: never; readonly citizenId: string }
  );

export const CreateMembership = ({
  className,
  showConfirmButton = false,
  organizationId,
  citizenId,
}: Props) => {
  const typeInputId = useId();
  const visibilityInputId = useId();

  const counterpartLabel = organizationId
    ? "Citizen hinzufügen"
    : "Organisation hinzufügen";

  return (
    <DialogForm
      trigger={
        <Button
          className={className}
          variant={organizationId ? "tertiary" : "secondary"}
          title={counterpartLabel}
        >
          <FaPlus /> Hinzufügen
        </Button>
      }
      heading={counterpartLabel}
      action={createOrganizationMembership}
      hiddenFields={[
        { name: "organizationId", value: organizationId },
        { name: "citizenId", value: citizenId },
      ]}
      secondarySubmit={
        showConfirmButton
          ? {
              label: "Speichern und bestätigen",
              name: "confirmed",
              value: ConfirmationStatus.CONFIRMED,
            }
          : undefined
      }
    >
      <TextInput
        name={organizationId ? "citizenId" : "organizationId"}
        label={
          organizationId
            ? "Citizen (Internal ID)"
            : "Organisation (Internal ID)"
        }
        required
        autoFocus
      />

      <label className="mt-6 block" htmlFor={typeInputId}>
        Typ
      </label>

      <Select
        className="mt-2"
        id={typeInputId}
        name="type"
        defaultValue={OrganizationMembershipType.MAIN}
      >
        <option value={OrganizationMembershipType.MAIN}>Main</option>
        <option value={OrganizationMembershipType.AFFILIATE}>Affiliate</option>
      </Select>

      <div className="mt-6 flex items-center justify-between">
        <label htmlFor={visibilityInputId}>Redacted</label>

        <YesNoCheckbox
          id={visibilityInputId}
          name="visibility"
          value={OrganizationMembershipVisibility.REDACTED}
        />
      </div>
    </DialogForm>
  );
};
