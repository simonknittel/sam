"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { FaPen } from "react-icons/fa";
import { renameOAuthGrant } from "../actions/renameOAuthGrant";
import { GrantCustomNameInput } from "./GrantCustomNameInput";

interface Props {
  readonly className?: string;
  readonly grantId: string;
  readonly displayName: string;
  readonly clientName: string;
  readonly customName: string | null;
}

export const RenameOAuthGrantButton = ({
  className,
  grantId,
  displayName,
  clientName,
  customName,
}: Props) => (
  <DialogForm
    trigger={
      <Button2
        className={className}
        type="button"
        variant={Button2Variant.IconOnly}
        tooltip={`${displayName} umbenennen`}
      >
        <FaPen />
      </Button2>
    }
    heading="Client umbenennen"
    action={renameOAuthGrant}
    hiddenFields={[{ name: "grantId", value: grantId }]}
  >
    <GrantCustomNameInput
      name="customName"
      defaultValue={customName ?? ""}
      clientName={clientName}
    />
  </DialogForm>
);
