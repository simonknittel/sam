import { FlowStatus } from "@sam-monorepo/application";
import { type SearchParams } from "nuqs/server";
import { getManageableFlows } from "../queries/getManageableFlows";
import { flowListFilters } from "../utils/flowListFilters";
import { FlowsTableClient } from "./FlowsTableClient";

const EMPTY_MESSAGE_BY_STATUS: Record<FlowStatus, string> = {
  [FlowStatus.Active]: "Es gibt noch keinen Karrierebaum.",
  [FlowStatus.Deleted]: "Es wurde kein Karrierebaum gelöscht.",
  [FlowStatus.All]: "Es gibt noch keinen Karrierebaum.",
};

interface Props {
  readonly searchParams: Promise<SearchParams>;
}

export const FlowsTable = async ({ searchParams }: Props) => {
  const { status, q: query } = await flowListFilters.load(searchParams);

  const flows = await getManageableFlows(status, query);

  /**
   * A reorder renumbers the whole list, so it may only be derived from a
   * table showing all live flows and nothing else.
   */
  const canReorder = status === FlowStatus.Active && !query;

  return (
    <FlowsTableClient
      flows={flows}
      canReorder={canReorder}
      emptyMessage={
        query
          ? "Kein Karrierebaum passt zu dieser Suche."
          : EMPTY_MESSAGE_BY_STATUS[status]
      }
    />
  );
};
