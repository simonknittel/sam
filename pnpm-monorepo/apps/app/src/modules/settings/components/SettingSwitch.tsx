"use client";

import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import type { ComponentProps } from "react";
import { SettingInputName } from "../utils/settingFormData";

interface Props extends Omit<
  ComponentProps<typeof YesNoCheckbox>,
  "name" | "value"
> {
  readonly settingKey: string;
}

/** A switch of a form for the action `saveSettingSwitches` */
export const SettingSwitch = ({ settingKey, ...checkboxProps }: Props) => (
  <>
    <input type="hidden" name={SettingInputName.Switch} value={settingKey} />
    <YesNoCheckbox name={settingKey} value="true" {...checkboxProps} />
  </>
);
