"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";

interface Props {
  /** The form gets the citizen ids as `<name>[]` */
  readonly name: string;
  /** The dialog has one field for each tier, thus each needs its own name */
  readonly label: string;
  readonly defaultValue: readonly string[];
  /**
   * The picker loads the citizens with `citizen;read`. Without it, the
   * citizens of the tier stay as they are.
   */
  readonly canPick: boolean;
  /**
   * The own owner of the page has full access and keeps no own grant (see
   * `removeOwnerGrants()`), thus the picker does not offer the owner
   */
  readonly ownerId: string | null;
}

/** The citizens of a tier of the wiki permission dialog */
export const WikiPageCitizenGrantsField = ({
  name,
  label,
  defaultValue,
  canPick,
  ownerId,
}: Props) => {
  if (canPick)
    return (
      <CitizenInput
        name={name}
        label={label}
        multiple
        defaultValue={[...defaultValue]}
        excludedCitizenIds={ownerId ? [ownerId] : []}
        className="mt-3"
      />
    );

  return defaultValue.map((citizenId) => (
    <input key={citizenId} type="hidden" name={`${name}[]`} value={citizenId} />
  ));
};
