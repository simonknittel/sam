import { FlowStatus } from "@sam-monorepo/application";
import { type SearchParams } from "nuqs/server";
import { getManageableFlows } from "../queries/getManageableFlows";
import { flowListFilters } from "../utils/flowListFilters";
import { FlowsTableClient } from "./FlowsTableClient";

interface Props {
  readonly searchParams: Promise<SearchParams>;
}

export const FlowsTable = async ({ searchParams }: Props) => {
  const filters = await flowListFilters.load(searchParams);
  const { status, q: query } = filters;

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
      activeFilters={flowListFilters.getActiveFilters(filters)}
    />
  );
};
