import { getRequestActor } from "@/modules/application";
import {
  citizenListFilters,
  LAST_SEEN_SORTS,
} from "@/modules/citizen/utils/citizenListFilters";
import { MultiSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/MultiSelectComboboxFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { RoleFilter } from "@/modules/roles/components/RoleFilter";
import { getVisibleRoles } from "@/modules/roles/utils/getRoles";
import { CitizenUnknownAttribute } from "@sam-monorepo/application";
import { MAXIMUM_CITIZEN_LIST_ROLE_FILTERS } from "@sam-monorepo/domain";

export const CitizenTableFilters = async () => {
  const actor = await getRequestActor();
  const showDiscordId = actor.authorize("discord-id", "read");
  const showTeamspeakId = actor.authorize("teamspeak-id", "read");
  const showLastSeenAt = actor.authorize("lastSeen", "read");

  const visibleRoles = await getVisibleRoles();
  const { fields } = citizenListFilters;

  return (
    <>
      <MultiSelectComboboxFilter
        filter={fields.unknown}
        choices={(fields.unknown.choices ?? []).filter(
          (choice) =>
            (choice.value !== CitizenUnknownAttribute.DiscordId ||
              showDiscordId) &&
            (choice.value !== CitizenUnknownAttribute.TeamspeakId ||
              showTeamspeakId),
        )}
      />

      {visibleRoles.length > 0 && (
        <RoleFilter
          filter={fields.role}
          max={MAXIMUM_CITIZEN_LIST_ROLE_FILTERS}
        />
      )}

      <SingleSelectComboboxFilter
        filter={fields.sort}
        choices={(fields.sort.choices ?? []).filter(
          (choice) => showLastSeenAt || !LAST_SEEN_SORTS.has(choice.value),
        )}
      />
    </>
  );
};
