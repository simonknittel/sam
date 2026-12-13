import {
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
} from "@/modules/common/utils/listFilters";
import { CitizenUnknownAttribute } from "@sam-monorepo/application";
import { MAXIMUM_CITIZEN_LIST_ROLE_FILTERS } from "@sam-monorepo/domain";
import { createSerializer } from "nuqs/server";

export enum CitizenTableSort {
  HandleAscending = "handle-asc",
  HandleDescending = "handle-desc",
  CreatedAtAscending = "created-at-asc",
  CreatedAtDescending = "created-at-desc",
  LastSeenAtAscending = "last-seen-at-asc",
  LastSeenAtDescending = "last-seen-at-desc",
}

/** The sorts that need `lastSeen;read` */
export const LAST_SEEN_SORTS: ReadonlySet<string> = new Set([
  CitizenTableSort.LastSeenAtDescending,
  CitizenTableSort.LastSeenAtAscending,
]);

/** The sidebar shows the attributes and the sorts that the viewer may read */
export const citizenListFilters = defineListFilters(
  {
    unknown: multiChoiceFilter({
      label: "Unbekannt",
      choices: [
        { value: CitizenUnknownAttribute.Handle, label: "Handles" },
        { value: CitizenUnknownAttribute.DiscordId, label: "Discord IDs" },
        { value: CitizenUnknownAttribute.TeamspeakId, label: "TeamSpeak IDs" },
      ],
    }),
    role: multiChoiceFilter({
      label: "Rollen",
      maxValues: MAXIMUM_CITIZEN_LIST_ROLE_FILTERS,
    }),
    sort: sortFilter({
      choices: [
        { value: CitizenTableSort.CreatedAtDescending, label: "Erstellt am ↓" },
        { value: CitizenTableSort.CreatedAtAscending, label: "Erstellt am ↑" },
        { value: CitizenTableSort.HandleAscending, label: "Handle A - Z" },
        { value: CitizenTableSort.HandleDescending, label: "Handle Z - A" },
        {
          value: CitizenTableSort.LastSeenAtDescending,
          label: "Zuletzt gesehen ↓",
        },
        {
          value: CitizenTableSort.LastSeenAtAscending,
          label: "Zuletzt gesehen ↑",
        },
      ],
      defaultValue: CitizenTableSort.CreatedAtDescending,
    }),
  },
  { cursorPagination: true },
);

export const serializeCitizenTableSearchParams = createSerializer(
  citizenListFilters.parsers,
);
