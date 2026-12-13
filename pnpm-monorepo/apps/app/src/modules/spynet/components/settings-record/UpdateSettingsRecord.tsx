"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import clsx from "clsx";
import { FaPen } from "react-icons/fa";
import type { SettingsRecord } from "./SettingsRecord";
import { SettingsRecordNameInput } from "./SettingsRecordNameInput";

interface Props {
  readonly className?: string;
  readonly action: (formData: FormData) => Promise<ActionResponse>;
  readonly record: SettingsRecord;
}

export const UpdateSettingsRecord = ({ className, action, record }: Props) => (
  <DialogForm
    trigger={
      <Button variant="tertiary" className={clsx(className)}>
        <FaPen />
        Bearbeiten
      </Button>
    }
    heading="Bearbeiten"
    action={action}
    hiddenFields={[{ name: "id", value: record.id }]}
  >
    <SettingsRecordNameInput defaultValue={record.name} />
  </DialogForm>
);
