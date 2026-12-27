"use client";

import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import {
  CAPABILITY_CATALOG,
  CapabilityKind,
  CapabilitySensitivity,
  READABLE_CAPABILITY_IDS,
  type CapabilityId,
  type ReadableCapabilityId,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { useId, useState } from "react";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";
import { CapabilityFieldNamesPopover } from "./CapabilityFieldNamesPopover";
import { CAPABILITY_LABELS } from "./catalogTexts";

/**
 * The owner selects a capability with a high sensitivity (for example the
 * log entries or the wallet balance) explicitly. Thus a grant to "Everyone"
 * does not share it by accident.
 */
const DEFAULT_CAPABILITY_IDS = READABLE_CAPABILITY_IDS.filter(
  (capabilityId) =>
    CAPABILITY_CATALOG[capabilityId].sensitivity ===
    CapabilitySensitivity.Normal,
);

/** Only a state has fields with names. The log entries have types. */
const isStateCapabilityId = (
  capabilityId: ReadableCapabilityId,
): capabilityId is StateCapabilityId =>
  CAPABILITY_CATALOG[capabilityId].kind === CapabilityKind.State;

interface Props {
  /** The capabilities of the grant that the owner changes. Null for a new grant. */
  readonly currentCapabilityIds: readonly CapabilityId[] | null;
}

/**
 * The states and the feeds of a live grant or a history grant. A grant
 * always covers a full capability (decision 10).
 */
export const CapabilityFields = ({ currentCapabilityIds }: Props) => {
  const [selectedCapabilityIds, setSelectedCapabilityIds] = useState<
    readonly ReadableCapabilityId[]
  >(() =>
    currentCapabilityIds
      ? READABLE_CAPABILITY_IDS.filter((capabilityId) =>
          currentCapabilityIds.includes(capabilityId),
        )
      : DEFAULT_CAPABILITY_IDS,
  );

  const toggleCapability = (
    capabilityId: ReadableCapabilityId,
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
        {READABLE_CAPABILITY_IDS.map((capabilityId) => (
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
  readonly capabilityId: ReadableCapabilityId;
  readonly isChecked: boolean;
  readonly onChange: (
    capabilityId: ReadableCapabilityId,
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

      {isStateCapabilityId(capabilityId) && (
        <CapabilityFieldNamesPopover capabilityId={capabilityId} />
      )}
    </li>
  );
};
