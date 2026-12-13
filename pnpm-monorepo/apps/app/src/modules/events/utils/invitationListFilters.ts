import {
  choiceFilter,
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
} from "@/modules/common/utils/listFilters";

export enum InvitationsTableStatus {
  All = "all",
  Open = "open",
  Declined = "declined",
}

export enum InvitationsTableSort {
  InvitedAtDescending = "invited-at-desc",
  InvitedAtAscending = "invited-at-asc",
  CitizenAscending = "citizen-asc",
  CitizenDescending = "citizen-desc",
}

/** The parameters differ from those of the participants on the same page */
export const invitationListFilters = defineListFilters({
  invitation_status: choiceFilter({
    label: "Status",
    choices: [
      { value: InvitationsTableStatus.All, label: "Alle" },
      { value: InvitationsTableStatus.Open, label: "Offen" },
      { value: InvitationsTableStatus.Declined, label: "Abgelehnt" },
    ],
    defaultValue: InvitationsTableStatus.All,
  }),
  invitation_role: multiChoiceFilter({ label: "Rollen" }),
  invitation_sort: sortFilter({
    choices: [
      {
        value: InvitationsTableSort.InvitedAtDescending,
        label: "Eingeladen am ↓",
      },
      {
        value: InvitationsTableSort.InvitedAtAscending,
        label: "Eingeladen am ↑",
      },
      { value: InvitationsTableSort.CitizenAscending, label: "Citizen A - Z" },
      { value: InvitationsTableSort.CitizenDescending, label: "Citizen Z - A" },
    ],
    defaultValue: InvitationsTableSort.InvitedAtDescending,
  }),
});
