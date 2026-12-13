import {
  defineListFilters,
  sortFilter,
} from "@/modules/common/utils/listFilters";

export enum CycleParticipantSort {
  MemberAscending = "member-asc",
  MemberDescending = "member-desc",
  SilcDescending = "silc-desc",
  SilcAscending = "silc-asc",
  StatusAscending = "status-asc",
  StatusDescending = "status-desc",
  CededDescending = "ceded-desc",
  CededAscending = "ceded-asc",
  AcceptedDescending = "accepted-desc",
  AcceptedAscending = "accepted-asc",
  DisbursedDescending = "disbursed-desc",
  DisbursedAscending = "disbursed-asc",
}

/**
 * The client table of the participants reads the sort from the URL, thus this
 * file must not import a value from the package `application`.
 */
export const cycleParticipantFilters = defineListFilters({
  sort: sortFilter({
    choices: [
      { value: CycleParticipantSort.MemberAscending, label: "Member A - Z" },
      { value: CycleParticipantSort.MemberDescending, label: "Member Z - A" },
      { value: CycleParticipantSort.SilcDescending, label: "SILC ↓" },
      { value: CycleParticipantSort.SilcAscending, label: "SILC ↑" },
      { value: CycleParticipantSort.StatusAscending, label: "Status ↑" },
      { value: CycleParticipantSort.StatusDescending, label: "Status ↓" },
      { value: CycleParticipantSort.CededDescending, label: "Abgetreten ↓" },
      { value: CycleParticipantSort.CededAscending, label: "Abgetreten ↑" },
      {
        value: CycleParticipantSort.AcceptedDescending,
        label: "Zugestimmt ↓",
      },
      { value: CycleParticipantSort.AcceptedAscending, label: "Zugestimmt ↑" },
      {
        value: CycleParticipantSort.DisbursedDescending,
        label: "Ausgezahlt ↓",
      },
      {
        value: CycleParticipantSort.DisbursedAscending,
        label: "Ausgezahlt ↑",
      },
    ],
    defaultValue: CycleParticipantSort.MemberAscending,
    sortsInBrowser: true,
  }),
});
