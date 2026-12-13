import { cache } from "react";
import { ALL_OWNERS } from "../utils/eventTemplateListFilters";
import { getEventTemplateOwners } from "./getEventTemplates";
import { getEventTemplateViewer } from "./getEventTemplateViewer";

/**
 * For the sidebar and the table of the event templates. Only `event;manage`
 * holders filter by owner: they see every template. For everyone else the
 * list has only the own and the shared templates, so the owner filter could
 * only hide rows.
 */
export const getEventTemplateFilterChoices = cache(async () => {
  const viewer = await getEventTemplateViewer();
  const owners = viewer.hasOverridePermission
    ? await getEventTemplateOwners()
    : [];

  return {
    owner: [
      { value: ALL_OWNERS, label: "Alle" },
      ...owners.map((owner) => ({
        value: owner.id,
        label: owner.handle ?? owner.id,
      })),
    ],
  };
});
