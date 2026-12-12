"use client";

import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import type { SettingInput, SettingInputType } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { SettingInputName } from "../../utils/settingFormData";
import { SettingSaveForm } from "../SettingSaveForm";

interface Props {
  readonly settingKey: string;
  readonly input: Extract<SettingInput, { type: SettingInputType.RoleList }>;
  readonly value: readonly string[];
  readonly extra?: ReactNode;
}

export const RoleListSettingField = ({
  settingKey,
  input,
  value,
  extra,
}: Props) => (
  <SettingSaveForm settingKey={settingKey}>
    <RolePicker
      mode={ItemPickerMode.Multiple}
      name={SettingInputName.Value}
      label={input.label}
      helpText={input.helpText}
      defaultValue={value}
      max={input.maximum}
    />

    {extra}
  </SettingSaveForm>
);
