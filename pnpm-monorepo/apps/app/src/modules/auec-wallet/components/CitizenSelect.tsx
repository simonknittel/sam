"use client";

import { Select } from "@/modules/common/components/form/Select";
import { LIVE_WINDOW_HOURS } from "@sam-monorepo/domain";
import { useId } from "react";
import {
  findListedOwner,
  getOwnerAccess,
  getOwnerDisplayName,
  OwnerAccess,
  type WalletOwner,
  type WalletOwners,
} from "../utils/walletOwners";

interface Props {
  readonly owners: WalletOwners;
  readonly value: string;
  readonly onChange: (citizenId: string) => void;
}

const getOwnerLabel = (owner: WalletOwner) => {
  const name = getOwnerDisplayName(owner.citizen);
  const access = getOwnerAccess(owner);

  switch (access) {
    case OwnerAccess.Full:
      return name;

    case OwnerAccess.LiveOnly:
      return `${name} (nur die letzten ${LIVE_WINDOW_HOURS} Stunden)`;

    case OwnerAccess.HistoryOnly:
      return `${name} (ohne die letzten ${LIVE_WINDOW_HOURS} Stunden)`;

    default:
      throw new Error(`Unknown owner access: ${access satisfies never}`);
  }
};

/** The viewer first, then the citizens who share their balance */
export const CitizenSelect = ({ owners, value, onChange }: Props) => {
  const id = useId();
  const isListed = findListedOwner(owners, value) !== undefined;

  return (
    <div className="flex min-w-52 flex-col gap-1">
      <label htmlFor={id} className="text-xs text-white/60">
        Citizen
      </label>

      <Select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-8! px-2! text-sm"
      >
        {!isListed && (
          <option disabled value={value}>
            Anderer Citizen
          </option>
        )}

        <option value={owners.viewer.id}>
          {getOwnerDisplayName(owners.viewer)} (du)
        </option>

        {owners.owners.map((owner) => (
          <option key={owner.citizen.id} value={owner.citizen.id}>
            {getOwnerLabel(owner)}
          </option>
        ))}

        {owners.hasMoreOwners && (
          <option disabled value="">
            Weitere Citizens werden nicht angezeigt
          </option>
        )}
      </Select>
    </div>
  );
};
