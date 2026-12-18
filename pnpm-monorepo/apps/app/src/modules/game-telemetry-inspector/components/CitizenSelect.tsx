"use client";

import { Select } from "@/modules/common/components/form/Select";
import { getCitizenDisplayName } from "@sam-monorepo/domain";
import { useId } from "react";
import {
  findListedOwner,
  type InspectorOwner,
  type InspectorOwners,
} from "../utils/inspectorOwners";

interface Props {
  readonly owners: InspectorOwners;
  readonly value: string;
  readonly onChange: (citizenId: string) => void;
}

const getDisplayName = (citizen: InspectorOwner["citizen"]) =>
  getCitizenDisplayName({ ...citizen, deletedAt: null });

const getOwnerLabel = (owner: InspectorOwner) => {
  const name = getDisplayName(owner.citizen);
  if (owner.liveCapabilityIds.length <= 0) return `${name} (nur Aktionen)`;
  return name;
};

/** The viewer first, then the citizens who share their data or actions */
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
          {getDisplayName(owners.viewer)} (du)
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
