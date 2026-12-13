import {
  defineListFilters,
  sortFilter,
} from "@/modules/common/utils/listFilters";

export enum CycleParticipantSort {
  MemberAscending = "member-asc",
  MemberDescending = "member-desc",
  SilcDescending = "silc-desc",
  SilcAscending = "silc-asc",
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
    ],
    defaultValue: CycleParticipantSort.MemberAscending,
  }),
});
