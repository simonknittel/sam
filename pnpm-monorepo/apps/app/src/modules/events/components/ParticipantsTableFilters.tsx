import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { RoleFilter } from "@/modules/roles/components/RoleFilter";
import { getVisibleRoles } from "@/modules/roles/utils/getRoles";
import { participantListFilters } from "../utils/participantListFilters";

export const ParticipantsTableFilters = async () => {
  const visibleRoles = await getVisibleRoles();
  const { fields } = participantListFilters;

  return (
    <>
      {visibleRoles.length > 0 && <RoleFilter filter={fields.role} />}

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
