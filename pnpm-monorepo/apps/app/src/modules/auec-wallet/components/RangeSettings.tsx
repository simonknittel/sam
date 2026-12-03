"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Modal from "@/modules/common/components/Modal";
import type { AuecWalletRangePreset } from "@sam-monorepo/domain";
import { useState } from "react";
import { FaCalendarDays } from "react-icons/fa6";
import { getWalletRangeLabel, type WalletRange } from "../utils/walletRange";
import { RangeForm } from "./RangeForm";

interface Props {
  readonly range: WalletRange;
  readonly isCurrentPatchAvailable: boolean;
  readonly onPreset: (preset: AuecWalletRangePreset) => void;
  readonly onDays: (days: { from: string; to: string }) => void;
}

export const RangeSettings = ({
  range,
  isCurrentPatchAvailable,
  onPreset,
  onDays,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const label = getWalletRangeLabel(range);

  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs text-white/60">Zeitraum</span>

      <Button2
        type="button"
        variant={Button2Variant.Secondary}
        onClick={() => setIsOpen(true)}
        aria-label={`Zeitraum: ${label}`}
      >
        <FaCalendarDays />
        {label}
      </Button2>

      <Modal
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        heading="Zeitraum"
        className="w-120"
      >
        {/* The dialog removes the form while it is closed, thus days which
            the user did not apply do not come back */}
        <RangeForm
          range={range}
          isCurrentPatchAvailable={isCurrentPatchAvailable}
          onPreset={(preset) => {
            onPreset(preset);
            setIsOpen(false);
          }}
          onDays={(days) => {
            onDays(days);
            setIsOpen(false);
          }}
        />
      </Modal>
    </div>
  );
};
