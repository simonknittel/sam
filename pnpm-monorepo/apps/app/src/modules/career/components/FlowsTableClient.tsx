"use client";

import { runAction } from "@/modules/actions/utils/runAction";
import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { useSortableList } from "@/modules/common/utils/useSortableList";
import {
  DndContext,
  closestCenter,
  type DragEndEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  restrictToParentElement,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers";
import {
  SortableContext,
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { ManageableFlowRow } from "@sam-monorepo/application";
import { startTransition, useOptimistic, useState } from "react";
import { FaPlus } from "react-icons/fa";
import { reorderFlows } from "../actions/reorderFlows";
import {
  DuplicateFlowModal,
  type DuplicationSource,
} from "./DuplicateFlowModal";
import { FlowRow } from "./FlowRow";

const HANDLE_COLUMN: TableColumn = {
  key: "handle",
  label: <span className="sr-only">Reihenfolge</span>,
  track: "40px",
  minWidth: 40,
};

const COLUMNS: TableColumn[] = [
  { key: "name", label: "Name", track: "minmax(180px,1.5fr)", minWidth: 180 },
  { key: "slug", label: "Slug", track: "minmax(140px,1fr)", minWidth: 140 },
  { key: "createdAt", label: "Erstellt", track: "160px", minWidth: 160 },
  { key: "updatedAt", label: "Geändert", track: "160px", minWidth: 160 },
  {
    key: "actions",
    label: "Aktionen",
    track: "80px",
    minWidth: 80,
    headerClassName: "sr-only",
  },
];

interface Props {
  readonly flows: readonly ManageableFlowRow[];
  readonly canReorder: boolean;
  readonly emptyMessage: string;
}

export const FlowsTableClient = ({
  flows,
  canReorder,
  emptyMessage,
}: Props) => {
  /**
   * A drop shows the new order immediately. When the action ends, the list
   * from the server replaces it: the new order after a save, the old order
   * after an error.
   */
  const [optimisticFlows, setOptimisticFlows] = useOptimistic(flows);

  const openCreateForm = useOpenCreateForm(CreateFormId.Flow);
  const [duplicationSource, setDuplicationSource] =
    useState<DuplicationSource | null>(null);

  const getFlowName = (id: UniqueIdentifier) =>
    optimisticFlows.find((flow) => flow.id === id)?.name ?? "";
  const { sensors, accessibility } = useSortableList(getFlowName);

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = optimisticFlows.findIndex((flow) => flow.id === active.id);
    const newIndex = optimisticFlows.findIndex((flow) => flow.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const nextFlows = arrayMove([...optimisticFlows], oldIndex, newIndex);

    const formData = new FormData();
    for (const flow of nextFlows) formData.append("flowId[]", flow.id);

    startTransition(async () => {
      setOptimisticFlows(nextFlows);
      await runAction(reorderFlows, formData);
    });
  };

  const columns = canReorder ? [HANDLE_COLUMN, ...COLUMNS] : COLUMNS;

  const rows = optimisticFlows.map((flow) => (
    <FlowRow
      key={flow.id}
      flow={flow}
      isSortable={canReorder}
      onDuplicate={(source) =>
        setDuplicationSource({ id: source.id, name: source.name })
      }
    />
  ));

  return (
    <>
      {/*
        The `id` is required, not cosmetic: without it dnd-kit derives its
        `aria-describedby` from a module-level counter that keeps climbing for
        the lifetime of the server process, while the browser's copy always
        restarts at 0 — so every server render would disagree with hydration.

        Without the modifiers the dragged row follows the pointer on both axes
        and past the table's edges, which grows the scroll container and pops
        its scrollbars up mid-drag.
      */}
      <DndContext
        id="career-flows"
        sensors={sensors}
        accessibility={accessibility}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={handleDragEnd}
      >
        <TableTile
          heading="Karrierebäume"
          cta={
            openCreateForm && (
              <Button2 type="button" onClick={openCreateForm}>
                <FaPlus />
                Anlegen
              </Button2>
            )
          }
          columns={columns}
          isEmpty={optimisticFlows.length === 0}
          emptyMessage={emptyMessage}
        >
          <SortableContext
            items={optimisticFlows.map((flow) => flow.id)}
            strategy={verticalListSortingStrategy}
          >
            {rows}
          </SortableContext>
        </TableTile>
      </DndContext>

      {duplicationSource && (
        <DuplicateFlowModal
          source={duplicationSource}
          onRequestClose={() => setDuplicationSource(null)}
        />
      )}
    </>
  );
};
