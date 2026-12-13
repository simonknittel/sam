"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  DialogForm,
  DialogFormErrorDisplay,
} from "@/modules/common/components/DialogForm";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";
import { SettingsRecordNameInput } from "./SettingsRecordNameInput";

interface Props {
  readonly className?: string;
  readonly action: (formData: FormData) => Promise<ActionResponse>;
}

export const CreateSettingsRecord = ({ className, action }: Props) => (
  <DialogForm
    trigger={
      <Button2 variant={Button2Variant.Secondary} className={clsx(className)}>
        <FaPlus />
        Hinzufügen
      </Button2>
    }
    heading="Hinzufügen"
    action={action}
    errorDisplay={DialogFormErrorDisplay.Inline}
  >
    <SettingsRecordNameInput />
  </DialogForm>
);
