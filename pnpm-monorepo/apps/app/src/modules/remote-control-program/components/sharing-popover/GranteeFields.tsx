"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import {
  GranteeKind,
  GrantOperation,
  isHistoryGranteeKind,
  MAXIMUM_GRANTEE_ROLES,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { FaGlobe, FaUser, FaUsers } from "react-icons/fa";
import { MdEvent } from "react-icons/md";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";
import { FieldError } from "./FieldError";
import { GranteeEventField } from "./GranteeEventField";

interface GranteeKindItem {
  readonly value: GranteeKind;
  readonly label: string;
  readonly icon: ReactNode;
  readonly hint: string;
}

/** The most narrow kind first */
const GRANTEE_KIND_ITEMS: GranteeKindItem[] = [
  {
    value: GranteeKind.citizen,
    label: "Citizen",
    icon: <FaUser aria-hidden />,
    hint: "Nur ein bestimmter Citizen.",
  },
  {
    value: GranteeKind.role,
    label: "Rollen",
    icon: <FaUsers aria-hidden />,
    hint: "Alle Citizens mit mindestens einer dieser Rollen.",
  },
  {
    value: GranteeKind.event_participants,
    label: "Event-Teilnehmer",
    icon: <MdEvent aria-hidden />,
    hint: "Die Teilnehmer, die Manager und der Organisator eines deiner Events.",
  },
  {
    value: GranteeKind.everyone,
    label: "Alle",
    icon: <FaGlobe aria-hidden />,
    hint: "Alle, die das Remote Control Program nutzen dürfen.",
  },
];

export interface GranteeKindOptions {
  /** The kind of the new grant: the members of an event get only live grants */
  readonly operation: GrantOperation;
  /** The citizen picker reads all citizens, which needs `citizen;read` */
  readonly canChooseCitizen: boolean;
  /** The owner can see at least one role */
  readonly canChooseRole: boolean;
  /** The event picker reads the events, which needs `event;read` */
  readonly canChooseEvent: boolean;
}

const getGranteeKindItems = ({
  operation,
  canChooseCitizen,
  canChooseRole,
  canChooseEvent,
}: GranteeKindOptions) =>
  GRANTEE_KIND_ITEMS.filter(
    ({ value }) =>
      (value !== GranteeKind.citizen || canChooseCitizen) &&
      (value !== GranteeKind.role || canChooseRole) &&
      (value !== GranteeKind.event_participants || canChooseEvent) &&
      (operation !== GrantOperation.ReadHistory || isHistoryGranteeKind(value)),
  );

/** "Everyone" is always in the list. The most narrow kind is the default. */
export const getDefaultGranteeKind = (options: GranteeKindOptions) =>
  getGranteeKindItems(options)[0]?.value ?? GranteeKind.everyone;

interface Props extends GranteeKindOptions {
  /** The question above the grantee kinds */
  readonly label: string;
  readonly granteeKind: GranteeKind;
  readonly onGranteeKindChange: (granteeKind: GranteeKind) => void;
  /** When the form has no citizen for the kind "citizen" */
  readonly citizenError: string | null;
  /** When the form has no role for the kind "role" */
  readonly rolesError: string | null;
  /** When the form has no event for the kind "event_participants" */
  readonly eventError: string | null;
  /** A change of the roles or of the event */
  readonly onGranteeChange: () => void;
}

/** The grantee kind and the grantee of a new grant */
export const GranteeFields = ({
  label,
  granteeKind,
  onGranteeKindChange,
  citizenError,
  rolesError,
  eventError,
  onGranteeChange,
  ...options
}: Props) => {
  const items = getGranteeKindItems(options);

  return (
    <div className="flex flex-col gap-3">
      <div>
        <p className="mb-1">{label}</p>

        <RadioGroup
          name={ShareGrantFormField.GranteeKind}
          label={label}
          items={items}
          value={granteeKind}
          onChange={(value) => onGranteeKindChange(value as GranteeKind)}
          equalWidth
          className="flex-wrap"
        />
      </div>

      {granteeKind === GranteeKind.citizen && (
        <div>
          <CitizenInput name={ShareGrantFormField.CitizenId} />
          <FieldError message={citizenError} />
        </div>
      )}

      {granteeKind === GranteeKind.role && (
        <div>
          <RolePicker
            mode={ItemPickerMode.Multiple}
            name={ShareGrantFormField.RoleIds}
            label="Rollen"
            max={MAXIMUM_GRANTEE_ROLES}
            onChange={onGranteeChange}
          />
          <FieldError message={rolesError} />
        </div>
      )}

      {granteeKind === GranteeKind.event_participants && (
        <GranteeEventField error={eventError} onChange={onGranteeChange} />
      )}
    </div>
  );
};
