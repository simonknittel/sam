"use client";

import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import {
  CAPABILITY_CATALOG,
  CATALOG_CAPABILITY_IDS,
  CapabilitySensitivity,
  type CatalogCapabilityId,
} from "@sam-monorepo/domain";
import { useId, useState } from "react";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";
import { CAPABILITY_LABELS } from "./catalogTexts";

/**
 * The owner selects a capability with a high sensitivity (for example the
 * log entries or the wallet balance) explicitly. Thus a grant to "Everyone"
 * does not share it by accident.
 */
const DEFAULT_CAPABILITY_IDS = CATALOG_CAPABILITY_IDS.filter(
  (capabilityId) =>
    CAPABILITY_CATALOG[capabilityId].sensitivity ===
    CapabilitySensitivity.Normal,
);

/**
 * The capabilities of a new grant. A grant always covers a full capability
 * (decision 10).
 */
export const CapabilityFields = () => {
  const [selectedCapabilityIds, setSelectedCapabilityIds] = useState<
    readonly CatalogCapabilityId[]
  >(DEFAULT_CAPABILITY_IDS);

  const toggleCapability = (
    capabilityId: CatalogCapabilityId,
    isChecked: boolean,
  ) => {
    setSelectedCapabilityIds((capabilityIds) =>
      isChecked
        ? [...capabilityIds, capabilityId]
        : capabilityIds.filter((selectedId) => selectedId !== capabilityId),
    );
  };

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1">Welche Daten möchtest du teilen?</legend>

      <ul className="flex flex-col gap-1">
        {CATALOG_CAPABILITY_IDS.map((capabilityId) => (
          <CapabilityOption
            key={capabilityId}
            capabilityId={capabilityId}
            isChecked={selectedCapabilityIds.includes(capabilityId)}
            onChange={toggleCapability}
          />
        ))}
      </ul>
    </fieldset>
  );
};

interface CapabilityOptionProps {
  readonly capabilityId: CatalogCapabilityId;
  readonly isChecked: boolean;
  readonly onChange: (
    capabilityId: CatalogCapabilityId,
    isChecked: boolean,
  ) => void;
}

const CapabilityOption = ({
  capabilityId,
  isChecked,
  onChange,
}: CapabilityOptionProps) => {
  const id = useId();

  return (
    <li className="flex items-center gap-2">
      <YesNoCheckbox
        id={id}
        hideLabel
        name={ShareGrantFormField.CapabilityIds}
        value={capabilityId}
        checked={isChecked}
        onChange={(event) => onChange(capabilityId, event.target.checked)}
      />

      <label
        htmlFor={id}
        className="cursor-pointer hover:text-white active:text-neutral-300"
      >
        {CAPABILITY_LABELS[capabilityId]}
      </label>
    </li>
  );
};
