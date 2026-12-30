"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { runAction } from "@/modules/actions/utils/runAction";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { startTransition } from "react";

interface Props {
  readonly className?: string;
  readonly label: string;
  readonly action: (formData: FormData) => Promise<ActionResponse>;
  readonly fields: Readonly<Record<string, string>>;
  readonly isEnabled: boolean;
  /** The caller shows the new value until the page has the saved one */
  readonly onChange: (isEnabled: boolean) => void;
  readonly disabled?: boolean;
}

/** Saves a tool or a tool group of a connected client at once */
export const McpSwitch = ({
  className,
  label,
  action,
  fields,
  isEnabled,
  onChange,
  disabled,
}: Props) => (
  <YesNoCheckbox
    className={className}
    hideLabel
    aria-label={label}
    checked={isEnabled}
    disabled={disabled}
    onChange={(event) => {
      const enabled = event.target.checked;

      const formData = new FormData();
      for (const [name, value] of Object.entries(fields))
        formData.set(name, value);
      formData.set("enabled", String(enabled));

      startTransition(async () => {
        onChange(enabled);
        await runAction(action, formData);
      });
    }}
  />
);
