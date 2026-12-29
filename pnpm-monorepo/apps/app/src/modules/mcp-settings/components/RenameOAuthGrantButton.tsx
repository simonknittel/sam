"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import { FaPen } from "react-icons/fa";
import { renameOAuthGrant } from "../actions/renameOAuthGrant";

interface Props {
  readonly className?: string;
  readonly grantId: string;
  readonly displayName: string;
  /** The name that the client gives itself */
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
    <TextInput
      label="Name"
      name="customName"
      defaultValue={customName ?? ""}
      placeholder={clientName}
      maxLength={OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH}
      autoComplete="off"
      hint={`Zum Beispiel der Name des Geräts. Ohne eigenen Namen zeigt SAM „${clientName}“.`}
    />
  </DialogForm>
);
