import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { wikiReportFilters } from "../utils/wikiReportFilters";

export const WikiReportsFilters = () => {
  const { fields } = wikiReportFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <SingleSelectComboboxFilter filter={fields.status} />

      <SingleSelectComboboxFilter filter={fields.sort} />
    </>
  );
};
