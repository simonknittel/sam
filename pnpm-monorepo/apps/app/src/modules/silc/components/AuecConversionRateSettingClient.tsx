"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2 } from "@/modules/common/components/Button2";
import { SilcSettingKey } from "@sam-monorepo/database/browser";
import clsx from "clsx";
import { useId, useState } from "react";
import { FaSave } from "react-icons/fa";
import { updateSilcSetting } from "../actions/updateSilcSetting";

interface Props {
  readonly className?: string;
  readonly conversionRate: number;
  /** `null` hides the total */
  readonly totalSilc: number | null;
}

export const AuecConversionRateSettingClient = ({
  className,
  conversionRate,
  totalSilc,
}: Props) => {
  const { state, formAction, isPending } = useAction(updateSilcSetting, {
    errorToast: false,
  });
  const inputId = useId();
  const [value, setValue] = useState(String(conversionRate));

  return (
    <form action={formAction} className={clsx(className)}>
      <input
        type="hidden"
        name="key"
        value={SilcSettingKey.AUEC_CONVERSION_RATE}
      />

      <label className="block" htmlFor={inputId}>
        Wie viel aUEC entspricht ein SILC?
      </label>
      <input
        className="mt-2 w-full rounded-secondary border border-neutral-800 bg-neutral-900 p-2 disabled:opacity-50"
        name="value"
        required
        type="number"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        id={inputId}
        disabled={isPending}
        min={1}
      />

      {totalSilc !== null && (
        <div className="mt-2 flex items-center gap-4">
          <div className="flex flex-col gap-1">
            <div className="text-sm text-gray-500">aUEC</div>
            {Number.parseInt(value).toLocaleString("de-de")}
          </div>

          <div className="text-sm text-gray-500">x</div>

          <div className="flex flex-col gap-1">
            <div className="text-sm text-gray-500">SILC</div>
            {totalSilc}
          </div>

          <div className="text-sm text-gray-500">=</div>

          <div className="flex flex-col gap-1">
            <div className="text-sm text-gray-500">Gesamt</div>
            <div className="font-bold">
              {(totalSilc * Number.parseInt(value || "1")).toLocaleString(
                "de-de",
              )}{" "}
              aUEC
            </div>
          </div>
        </div>
      )}

      <Button2 type="submit" className="mt-4 ml-auto">
        {isPending ? <AsciiSpinner /> : <FaSave />}
        Speichern
      </Button2>

      <ActionErrorNote className="mt-4" state={state} />
    </form>
  );
};
