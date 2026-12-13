import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { getEventTemplateOwners } from "../queries/getEventTemplates";
import { getEventTemplateViewer } from "../queries/getEventTemplateViewer";
import {
  ALL_OWNERS,
  eventTemplateListFilters,
} from "../utils/eventTemplateListFilters";

/**
 * The owner filter only exists for `event;manage` holders, who see every
 * template anyway — for everyone else the list is already narrowed to their
 * own and their shared ones, so filtering by owner could only ever hide
 * rows, never reveal any.
 */
export const EventTemplatesFilters = async () => {
  const [viewer, owners] = await Promise.all([
    getEventTemplateViewer(),
    getEventTemplateOwners(),
  ]);

  const { fields } = eventTemplateListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.q} />

      <RadioFilter filter={fields.sharing} />

      <RadioFilter filter={fields.status} />

      {viewer.hasOverridePermission && owners.length > 0 && (
        <SingleSelectComboboxFilter
          filter={fields.owner}
          placeholder="Citizen suchen..."
          choices={[
            { value: ALL_OWNERS, label: "Alle" },
            ...owners.map((owner) => ({
              value: owner.id,
              label: owner.handle ?? owner.id,
            })),
          ]}
        />
      )}
    </>
  );
};
