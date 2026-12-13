import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { getEventTemplateFilterChoices } from "../queries/getEventTemplateFilterChoices";
import { eventTemplateListFilters } from "../utils/eventTemplateListFilters";

export const EventTemplatesFilters = async () => {
  const choices = await getEventTemplateFilterChoices();
  const { fields } = eventTemplateListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <RadioFilter filter={fields.sharing} />

      <RadioFilter filter={fields.status} />

      {/* The choices always have "Alle" */}
      {choices.owner.length > 1 && (
        <SingleSelectComboboxFilter
          filter={fields.owner}
          placeholder="Citizen suchen..."
          choices={choices.owner}
        />
      )}
    </>
  );
};
