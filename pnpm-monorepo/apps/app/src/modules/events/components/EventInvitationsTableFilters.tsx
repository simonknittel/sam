import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { RoleFilter } from "@/modules/roles/components/RoleFilter";
import { getVisibleRoles } from "@/modules/roles/utils/getRoles";
import { invitationListFilters } from "../utils/invitationListFilters";

export const EventInvitationsTableFilters = async () => {
  const visibleRoles = await getVisibleRoles();
  const { fields } = invitationListFilters;

  return (
    <>
      <RadioFilter filter={fields.invitation_status} />

      {visibleRoles.length > 0 && (
        <RoleFilter filter={fields.invitation_role} />
      )}

      <SingleSelectComboboxFilter filter={fields.invitation_sort} />
    </>
  );
};
