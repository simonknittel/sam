"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { useCanChooseCitizens } from "@/modules/citizen/hooks/useCanChooseCitizens";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2 } from "@/modules/common/components/Button2";
import { HiddenFields } from "@/modules/common/components/form/HiddenFields";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import { useRolesContext } from "@/modules/roles/components/RolesContext";
import { api } from "@/trpc/react";
import { useId } from "react";
import { FaSave } from "react-icons/fa";
import { updateGameMfdDashboardAccess } from "../../actions/updateGameMfdDashboardAccess";

interface Props {
  readonly dashboardId: string;
  readonly isSharedWithEveryone: boolean;
  readonly roleIds: readonly string[];
  readonly citizenIds: readonly string[];
}

export const DashboardSharingForm = ({
  dashboardId,
  isSharedWithEveryone,
  roleIds,
  citizenIds,
}: Props) => {
  const { isPending, submitWithoutReset } = useAction(
    updateGameMfdDashboardAccess,
  );
  const everyoneId = useId();
  const canChooseRoles = useRolesContext().roles.length > 0;
  const canChooseCitizens = Boolean(useCanChooseCitizens());
  /**
   * The form sends all grants. The picker has the chosen citizens only after
   * it loaded, thus a save before that removes them.
   */
  const { isSuccess: hasCitizens } = api.citizens.getAllCitizens.useQuery(
    undefined,
    { enabled: canChooseCitizens },
  );

  return (
    <form onSubmit={submitWithoutReset} className="flex flex-col gap-4">
      {/* The grants that the user cannot choose stay */}
      <HiddenFields
        fields={[
          { name: "dashboardId", value: dashboardId },
          ...(canChooseRoles
            ? []
            : roleIds.map((value) => ({ name: "roleId[]", value }))),
          ...(canChooseCitizens
            ? []
            : citizenIds.map((value) => ({ name: "citizenId[]", value }))),
        ]}
      />

      <div>
        <label htmlFor={everyoneId} className="mb-1 block">
          Mit allen teilen
        </label>
        <YesNoCheckbox
          id={everyoneId}
          name="isSharedWithEveryone"
          value="true"
          defaultChecked={isSharedWithEveryone}
        />
      </div>

      {canChooseRoles && (
        <RolePicker
          mode={ItemPickerMode.Multiple}
          name="roleId[]"
          label="Rollen"
          defaultValue={roleIds}
        />
      )}

      {canChooseCitizens && (
        <CitizenInput
          name="citizenId"
          label="Citizens"
          multiple
          defaultValue={[...citizenIds]}
        />
      )}

      <div className="flex justify-end">
        <Button2
          type="submit"
          disabled={isPending || (canChooseCitizens && !hasCitizens)}
        >
          {isPending ? <AsciiSpinner /> : <FaSave />}
          Speichern
        </Button2>
      </div>
    </form>
  );
};
