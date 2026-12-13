import {
  defineListFilters,
  textFilter,
} from "@/modules/common/utils/listFilters";

export const birthdayListFilters = defineListFilters({
  q: textFilter({ label: "Citizen", placeholder: "Handle..." }),
});
