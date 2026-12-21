"use client";

import { Select } from "@/modules/common/components/form/Select";
import { useId } from "react";
import {
  getListedCitizenName,
  type ListedOwner,
  type ListedOwners,
} from "../utils/listedOwners";

interface Props<Owner extends ListedOwner> {
  readonly owners: ListedOwners<Owner>;
  readonly value: string;
  readonly onChange: (citizenId: string) => void;
  /** The text of the option of an owner from its name, for example with its access */
  readonly getLabel: (owner: Owner, name: string) => string;
}

/** The viewer first, then the other owners of the list */
export const OwnerSelect = <Owner extends ListedOwner>({
  owners,
  value,
  onChange,
  getLabel,
}: Props<Owner>) => {
  const id = useId();
  const isListed =
    value === owners.viewer.id ||
    owners.owners.some(({ citizen }) => citizen.id === value);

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
          {getListedCitizenName(owners.viewer)} (du)
        </option>

        {owners.owners.map((owner) => (
          <option key={owner.citizen.id} value={owner.citizen.id}>
            {getLabel(owner, getListedCitizenName(owner.citizen))}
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
