import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DragHandle } from "@/modules/common/components/DragHandle";
import { SORTABLE_HANDLE_ATTRIBUTES } from "@/modules/common/utils/dragAndDrop";
import { useSortableList } from "@/modules/common/utils/useSortableList";
import {
  closestCenter,
  DndContext,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import {
  restrictToHorizontalAxis,
  restrictToParentElement,
} from "@dnd-kit/modifiers";
import {
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  MAXIMUM_DASHBOARD_PAGES,
  type DashboardPage,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa6";

const getPageLabel = (page: DashboardPage) => page.name || "Ohne Namen";

interface Props {
  readonly pages: readonly DashboardPage[];
  readonly currentPageId: string;
  readonly onOpen: (pageId: string) => void;
  /** The page goes to the place of the other page */
  readonly onMove: (pageId: string, otherPageId: string) => void;
  readonly onAdd: () => void;
}

/** The pages of the dashboard. The user opens, moves and adds them here. */
export const PageTabs = ({
  pages,
  currentPageId,
  onOpen,
  onMove,
  onAdd,
}: Props) => {
  const getName = (id: UniqueIdentifier) => {
    const page = pages.find((entry) => entry.id === id);
    return page ? getPageLabel(page) : "";
  };
  const { sensors, accessibility, autoScroll } = useSortableList(getName);

  return (
    // For the `id` and the modifiers, see `FlowsTableClient`
    <DndContext
      id="game-mfd-pages"
      sensors={sensors}
      accessibility={accessibility}
      autoScroll={autoScroll}
      collisionDetection={closestCenter}
      modifiers={[restrictToHorizontalAxis, restrictToParentElement]}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id)
          onMove(String(active.id), String(over.id));
      }}
    >
      <div
        role="group"
        aria-label="Seiten"
        // `relative`: else the hidden text of the plus button widens the page
        className="relative flex flex-none gap-1 overflow-x-auto p-1"
      >
        <SortableContext
          items={pages.map(({ id }) => id)}
          strategy={horizontalListSortingStrategy}
        >
          {/* Its own element: a tab must not move over the plus button */}
          <div className="flex flex-none gap-1">
            {pages.map((page) => (
              <PageTab
                key={page.id}
                page={page}
                isCurrent={page.id === currentPageId}
                isSortable={pages.length > 1}
                onOpen={() => onOpen(page.id)}
              />
            ))}
          </div>
        </SortableContext>

        {pages.length < MAXIMUM_DASHBOARD_PAGES && (
          <Button2
            type="button"
            variant={Button2Variant.IconOnly}
            tooltip="Seite hinzufügen"
            onClick={onAdd}
          >
            <FaPlus />
          </Button2>
        )}
      </div>
    </DndContext>
  );
};

interface PageTabProps {
  readonly page: DashboardPage;
  readonly isCurrent: boolean;
  readonly isSortable: boolean;
  readonly onOpen: () => void;
}

const PageTab = ({ page, isCurrent, isSortable, onOpen }: PageTabProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: page.id,
    disabled: !isSortable,
    attributes: SORTABLE_HANDLE_ATTRIBUTES,
  });
  const label = getPageLabel(page);

  return (
    /**
     * The mouse can drag the whole tab. The keyboard needs the handle (the
     * activator node), because Enter and Space on the name open the page.
     */
    <div
      ref={setNodeRef}
      {...listeners}
      style={{
        // Without the scale of `CSS.Transform`: the tabs have different widths
        transform: CSS.Translate.toString(transform),
        transition,
      }}
      className={clsx(
        "flex flex-none items-center rounded-secondary transition-colors",
        {
          "relative z-10": isDragging,
          "bg-neutral-700": isCurrent,
          "bg-neutral-900 text-neutral-400 hover:bg-neutral-800": !isCurrent,
        },
      )}
    >
      {isSortable && (
        <DragHandle
          ref={setActivatorNodeRef}
          label={`"${label}" verschieben`}
          className="h-8 w-6"
          {...attributes}
        />
      )}

      <button
        type="button"
        aria-current={isCurrent ? "page" : undefined}
        onClick={onOpen}
        className={clsx(
          "min-h-8 cursor-pointer rounded-secondary pr-3 font-mono text-sm uppercase outline-offset-2 outline-interaction-700 focus-visible:outline-2 active:bg-neutral-700",
          { "pl-1": isSortable, "pl-3": !isSortable },
        )}
      >
        {label}
      </button>
    </div>
  );
};
