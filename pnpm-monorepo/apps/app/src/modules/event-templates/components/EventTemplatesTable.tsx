import { requireAuthenticationPage } from "@/modules/auth/server";
import { type SearchParams } from "nuqs/server";
import { getEventTemplateFilterChoices } from "../queries/getEventTemplateFilterChoices";
import { getEventTemplates } from "../queries/getEventTemplates";
import { getEventTemplateViewer } from "../queries/getEventTemplateViewer";
import { eventTemplateListFilters } from "../utils/eventTemplateListFilters";
import { EventTemplatesTableClient } from "./EventTemplatesTableClient";

interface Props {
  readonly searchParams: Promise<SearchParams>;
}

export const EventTemplatesTable = async ({ searchParams }: Props) => {
  const filters = await eventTemplateListFilters.load(
    searchParams,
    await getEventTemplateFilterChoices(),
  );
  const { status, sharing, owner, q: query } = filters;

  const authentication = await requireAuthenticationPage();
  const [viewer, entries, canCreate] = await Promise.all([
    getEventTemplateViewer(),
    getEventTemplates({
      status,
      sharing,
      ownerId: owner || null,
      query,
    }),
    authentication.authorize("event", "create"),
  ]);

  return (
    <EventTemplatesTableClient
      entries={entries}
      showOwner={viewer.hasOverridePermission}
      canCreate={canCreate}
      activeFilters={eventTemplateListFilters.getActiveFilters(filters)}
    />
  );
};
