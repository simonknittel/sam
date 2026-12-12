"use client";

import { useSettingDraftValue } from "@/modules/settings/components/SettingDraftValue";

interface Props {
  readonly totalSilc: number;
}

/** The total of all SILC in aUEC with the conversion rate before the save */
export const AuecConversionPreview = ({ totalSilc }: Props) => {
  const conversionRate = useSettingDraftValue() ?? "";

  return (
    <div className="mt-2 flex items-center gap-4">
      <div className="flex flex-col gap-1">
        <div className="text-sm text-gray-500">aUEC</div>
        {Number.parseInt(conversionRate).toLocaleString("de-de")}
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
          {(totalSilc * Number.parseInt(conversionRate || "1")).toLocaleString(
            "de-de",
          )}{" "}
          aUEC
        </div>
      </div>
    </div>
  );
};
