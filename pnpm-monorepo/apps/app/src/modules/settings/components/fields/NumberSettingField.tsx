"use client";

import type { SettingInput, SettingInputType } from "@sam-monorepo/domain";
import { useId, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { SettingInputName } from "../../utils/settingFormData";
import { SettingDraftValueProvider } from "../SettingDraftValue";
import { SettingSaveForm } from "../SettingSaveForm";

interface Props {
  readonly settingKey: string;
  readonly input: Extract<SettingInput, { type: SettingInputType.Number }>;
  readonly value: number;
  readonly extra?: ReactNode;
}

export const NumberSettingField = ({
  settingKey,
  input,
  value,
  extra,
}: Props) => (
  <SettingSaveForm settingKey={settingKey}>
    <NumberInput input={input} value={value} extra={extra} />
  </SettingSaveForm>
);

/** In the form, for its pending state */
const NumberInput = ({ input, value, extra }: Omit<Props, "settingKey">) => {
  const inputId = useId();
  const { pending } = useFormStatus();
  const [draftValue, setDraftValue] = useState(String(value));

  return (
    <SettingDraftValueProvider value={draftValue}>
      <label className="block" htmlFor={inputId}>
        {input.label}
      </label>
      <input
        className="mt-2 w-full rounded-secondary border border-neutral-800 bg-neutral-900 p-2 disabled:opacity-50"
        name={SettingInputName.Value}
        required
        type="number"
        value={draftValue}
        onChange={(event) => setDraftValue(event.target.value)}
        id={inputId}
        disabled={pending}
        min={input.minimum}
      />

      {extra}
    </SettingDraftValueProvider>
  );
};
