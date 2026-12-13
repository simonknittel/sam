import { requireAuthenticationPage } from "@/modules/auth/server";
import { EventTemplateStatus } from "@sam-monorepo/application";
import { type SearchParams } from "nuqs/server";
import { getEventTemplates } from "../queries/getEventTemplates";
import { getEventTemplateViewer } from "../queries/getEventTemplateViewer";
import { eventTemplateListFilters } from "../utils/eventTemplateListFilters";
import { EventTemplatesTableClient } from "./EventTemplatesTableClient";

const EMPTY_MESSAGE_BY_STATUS: Record<EventTemplateStatus, string> = {
  [EventTemplateStatus.Active]: "Es gibt noch keine Event-Vorlage.",
  [EventTemplateStatus.Deleted]: "Es wurde keine Event-Vorlage gelöscht.",
  [EventTemplateStatus.All]: "Es gibt noch keine Event-Vorlage.",
};

interface Props {
  readonly searchParams: Promise<SearchParams>;
}

export const EventTemplatesTable = async ({ searchParams }: Props) => {
  const {
    status,
    sharing,
    owner,
    q: query,
  } = await eventTemplateListFilters.load(searchParams);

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
      emptyMessage={
        query
          ? "Keine Event-Vorlage passt zu dieser Suche."
          : EMPTY_MESSAGE_BY_STATUS[status]
      }
    />
  );
};
