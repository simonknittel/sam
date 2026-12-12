"use client";

import { SettingSwitch } from "@/modules/settings/components/SettingSwitch";
import { SettingSwitchesForm } from "@/modules/settings/components/SettingSwitchesForm";
import type { SeasonalEventKey } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useId } from "react";

export interface SeasonalThemeSettingRow {
  readonly eventKey: SeasonalEventKey;
  readonly settingKey: string;
  readonly title: string;
  readonly dateRangeLabel: string;
  readonly enabled: boolean;
}

interface Props {
  readonly className?: string;
  readonly rows: readonly SeasonalThemeSettingRow[];
}

export const SeasonalThemeSettingsForm = ({ className, rows }: Props) => (
  <SettingSwitchesForm className={clsx("flex flex-col", className)}>
    {rows.map((row) => (
      <SeasonalThemeSettingField key={row.eventKey} row={row} />
    ))}
  </SettingSwitchesForm>
);

interface SeasonalThemeSettingFieldProps {
  readonly row: SeasonalThemeSettingRow;
}

const SeasonalThemeSettingField = ({ row }: SeasonalThemeSettingFieldProps) => {
  const inputId = useId();

  return (
    <div className="flex items-center gap-4 py-2">
      <div className="flex-1">
        <label htmlFor={inputId} className="cursor-pointer">
          {row.title}
        </label>

        <p className="text-sm text-neutral-500">{row.dateRangeLabel}</p>
      </div>

      <SettingSwitch
        /**
         * The key carries the stored state: a render with new data from the
         * server mounts the switch again, thus the stored state wins over the
         * state the browser holds for the element.
         */
        key={`${row.eventKey}:${String(row.enabled)}`}
        id={inputId}
        settingKey={row.settingKey}
        defaultChecked={row.enabled}
        hideLabel
        className="flex-none"
      />
    </div>
  );
};
