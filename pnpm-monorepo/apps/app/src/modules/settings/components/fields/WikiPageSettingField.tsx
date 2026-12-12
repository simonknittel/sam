"use client";

import { WikiPageSelect } from "@/modules/wiki/components/WikiPageSelect";
import type { WikiPageTargetOption } from "@/modules/wiki/utils/getWikiPageTargets";
import type { SettingInput, SettingInputType } from "@sam-monorepo/domain";
import { useId, type ReactNode } from "react";
import { SettingInputName } from "../../utils/settingFormData";
import { SettingSaveForm } from "../SettingSaveForm";

interface Props {
  readonly settingKey: string;
  readonly input: Extract<SettingInput, { type: SettingInputType.WikiPage }>;
  readonly value: string | null;
  readonly options: readonly WikiPageTargetOption[];
  readonly extra?: ReactNode;
}

/** The empty option removes the page */
export const WikiPageSettingField = ({
  settingKey,
  input,
  value,
  options,
  extra,
}: Props) => {
  const selectId = useId();

  return (
    <SettingSaveForm settingKey={settingKey}>
      <label className="mb-1 block" htmlFor={selectId}>
        {input.label}
      </label>
      <WikiPageSelect
        id={selectId}
        name={SettingInputName.Value}
        defaultValue={value ?? ""}
        targets={options}
        emptyOptionLabel="Keine"
      />
      {input.helpText && (
        <p className="mt-1 text-xs text-white/40">{input.helpText}</p>
      )}

      {extra}
    </SettingSaveForm>
  );
};
