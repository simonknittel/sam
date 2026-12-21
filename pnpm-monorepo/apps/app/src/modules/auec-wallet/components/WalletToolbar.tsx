"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { OwnerSelect } from "@/modules/remote-control-program/components/OwnerSelect";
import type { RouterOutputs } from "@/trpc/react";
import type { TimeRangePreset } from "@sam-monorepo/domain";
import { FaRotate } from "react-icons/fa6";
import { getOwnerLabel } from "../utils/walletOwners";
import type { WalletRange } from "../utils/walletRange";
import { toGameEnvironmentParameter } from "../utils/walletSearchParams";
import { RangeSettings } from "./RangeSettings";

interface Props {
  readonly owners: RouterOutputs["auecWallet"]["listOwners"];
  readonly ownerCitizenId: string;
  readonly onOwnerChange: (citizenId: string) => void;
  /** Empty while the game environments load or when the owner has none */
  readonly gameEnvironments: readonly (string | null)[];
  readonly gameEnvironment: string | null;
  readonly onGameEnvironmentChange: (parameter: string) => void;
  readonly range: WalletRange;
  readonly isCurrentPatchAvailable: boolean;
  readonly onPreset: (preset: TimeRangePreset) => void;
  readonly onDays: (days: { from: string; to: string }) => void;
  /** Null: the game environment has no patches */
  readonly isPatchesVisible: boolean | null;
  readonly onPatchesVisibleChange: (isVisible: boolean) => void;
  readonly onRefresh: () => void;
}

export const WalletToolbar = ({
  owners,
  ownerCitizenId,
  onOwnerChange,
  gameEnvironments,
  gameEnvironment,
  onGameEnvironmentChange,
  range,
  isCurrentPatchAvailable,
  onPreset,
  onDays,
  isPatchesVisible,
  onPatchesVisibleChange,
  onRefresh,
}: Props) => {
  return (
    <div className="flex flex-wrap items-end gap-4 rounded-primary bg-secondary p-2">
      <OwnerSelect
        owners={owners}
        value={ownerCitizenId}
        onChange={onOwnerChange}
        getLabel={getOwnerLabel}
      />

      {gameEnvironments.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-xs text-white/60">Environment</span>

          <RadioGroup
            name="game_environment"
            label="Environment"
            items={gameEnvironments.map((item) => ({
              value: toGameEnvironmentParameter(item),
              label: item ?? "Unbekannt",
            }))}
            value={toGameEnvironmentParameter(gameEnvironment)}
            onChange={onGameEnvironmentChange}
          />
        </div>
      )}

      <RangeSettings
        range={range}
        isCurrentPatchAvailable={isCurrentPatchAvailable}
        onPreset={onPreset}
        onDays={onDays}
      />

      {isPatchesVisible !== null && (
        <YesNoCheckbox
          yesLabel={<span className="text-sm">Patches anzeigen</span>}
          noLabel={<span className="text-sm">Patches anzeigen</span>}
          labelClassName="w-auto"
          checked={isPatchesVisible}
          onChange={(event) => onPatchesVisibleChange(event.target.checked)}
        />
      )}

      <Button2
        type="button"
        variant={Button2Variant.Secondary}
        onClick={onRefresh}
        className="ml-auto"
      >
        <FaRotate />
        Aktualisieren
      </Button2>
    </div>
  );
};
