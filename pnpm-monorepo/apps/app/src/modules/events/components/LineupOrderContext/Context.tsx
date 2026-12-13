"use client";

import { runAction } from "@/modules/actions/utils/runAction";
import {
  SortableTreeProvider,
  useSortableTreeStatus,
} from "@/modules/common/components/SortableTree";
import {
  moveTreeNode,
  type SortableTreeNode,
  type TreeMove,
} from "@/modules/common/utils/sortableTree";
import { updateEventLineupOrder } from "@/modules/events/actions/updateEventLineupOrder";
import type { VariantCatalog } from "@/modules/fleet/queries/getVariantCatalog";
import type { EventLineupCitizen } from "@sam-monorepo/application";
import type { Ship } from "@sam-monorepo/database/browser";
import { LINEUP_MAX_DEPTH } from "@sam-monorepo/domain";
import clsx from "clsx";
import { createContext, useContext } from "react";
import {
  eventContainerFormValues,
  type EventContainer,
} from "../../utils/eventContainer";
import { Position, type PositionType } from "../Position";

interface LineupOrderContext {
  /**
   * A position row carries only one of the two container columns, so the
   * container comes from the page rather than from a row.
   */
  container: EventContainer;
}

const LineupOrderContext = createContext<LineupOrderContext | undefined>(
  undefined,
);

const toTreeNodes = (positions: readonly PositionType[]): SortableTreeNode[] =>
  positions.map((position) => ({
    id: position.id,
    children: toTreeNodes(position.childPositions ?? []),
  }));

const collectNames = (positions: readonly PositionType[]): [string, string][] =>
  positions.flatMap((position) => [
    [position.id, position.name],
    ...collectNames(position.childPositions ?? []),
  ]);

interface Props {
  readonly className?: string;
  readonly container: EventContainer;
  readonly positions: PositionType[];
  readonly showManage?: boolean;
  /** See `Positions` */
  readonly showCopy?: boolean;
  readonly variantCatalog: VariantCatalog;
  readonly myShips: readonly Pick<Ship, "variantId">[];
  /** Only the roles that the lineup requires */
  readonly myRoleIds: readonly string[];
  readonly allEventCitizens: EventLineupCitizen[];
  readonly showActions?: boolean;
}

/**
 * The positions keep the order of the server during a move. The server checks
 * the depth again, and the page shows the new order after its refresh.
 */
export const LineupOrderProvider = ({
  container,
  positions,
  showManage,
  ...listProps
}: Props) => {
  const treeNodes = toTreeNodes(positions);
  const names = new Map(collectNames(positions));
  const getName = (id: string) => names.get(id) ?? "";

  const handleMove = async ({ activeId, slot }: TreeMove) => {
    const formData = new FormData();
    for (const [name, value] of Object.entries(
      eventContainerFormValues(container),
    ))
      formData.append(name, value);
    formData.append(
      "order",
      JSON.stringify(moveTreeNode(treeNodes, activeId, slot)),
    );

    await runAction(updateEventLineupOrder, formData);
  };

  return (
    <LineupOrderContext value={{ container }}>
      <SortableTreeProvider
        id="event-lineup"
        nodes={treeNodes}
        maxDepth={LINEUP_MAX_DEPTH}
        getName={getName}
        onMove={handleMove}
        isDisabled={!showManage}
      >
        <PositionList
          positions={positions}
          showManage={showManage}
          {...listProps}
        />
      </SortableTreeProvider>
    </LineupOrderContext>
  );
};

type PositionListProps = Omit<Props, "container">;

const PositionList = ({
  className,
  positions,
  showManage,
  showCopy,
  variantCatalog,
  myShips,
  myRoleIds,
  allEventCitizens,
  showActions,
}: PositionListProps) => {
  const { isPending } = useSortableTreeStatus();

  return (
    <div
      className={clsx(
        {
          "pointer-events-none animate-pulse cursor-wait": isPending,
        },
        className,
      )}
    >
      {positions.map((position) => (
        <Position
          key={position.id}
          position={position}
          showManage={showManage}
          showCopy={showCopy}
          variantCatalog={variantCatalog}
          myShips={myShips}
          myRoleIds={myRoleIds}
          allEventCitizens={allEventCitizens}
          showActions={showActions}
          groupLevel={1}
        />
      ))}
    </div>
  );
};

export function useLineupOrder() {
  const context = useContext(LineupOrderContext);
  if (!context) throw new Error("Provider missing!");
  return context;
}
