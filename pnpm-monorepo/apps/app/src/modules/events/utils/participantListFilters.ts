import {
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
} from "@/modules/common/utils/listFilters";

export enum ParticipantsTableSort {
  CitizenAscending = "citizen-asc",
  CitizenDescending = "citizen-desc",
  JoinedAtAscending = "joined-at-asc",
  JoinedAtDescending = "joined-at-desc",
}

export const participantListFilters = defineListFilters({
  role: multiChoiceFilter({ label: "Rollen" }),
  sort: sortFilter({
    choices: [
      { value: ParticipantsTableSort.CitizenAscending, label: "Citizen A - Z" },
      {
        value: ParticipantsTableSort.CitizenDescending,
        label: "Citizen Z - A",
      },
      {
        value: ParticipantsTableSort.JoinedAtAscending,
        label: "Zugesagt am ↑",
      },
      {
        value: ParticipantsTableSort.JoinedAtDescending,
        label: "Zugesagt am ↓",
      },
    ],
    defaultValue: ParticipantsTableSort.CitizenAscending,
  }),
});
