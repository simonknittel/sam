"use client";

import {
  DndContext,
  KeyboardCode,
  useDraggable,
  useDroppable,
  type AutoScrollOptions,
  type CollisionDetection,
  type DndContextProps,
  type DragMoveEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
} from "@dnd-kit/core";
import clsx from "clsx";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import {
  SCREEN_READER_INSTRUCTIONS,
  SORTABLE_HANDLE_ATTRIBUTES,
  useDragAndDropSensors,
} from "../utils/dragAndDrop";
import {
  buildTreeModel,
  getCurrentTreeDropSlot,
  getKeyboardTreeDropSlots,
  getLastVisibleRowId,
  getPointerTreeDropSlot,
  getSiblingIdsWithout,
  hasHiddenChildren,
  isSameTreeDropSlot,
  toTreeDropTarget,
  TreeDropPosition,
  type SortableTreeNode,
  type TreeDropRules,
  type TreeDropSlot,
  type TreeDropTarget,
  type TreeModel,
  type TreeMove,
} from "../utils/sortableTree";

type TreeDrop = Omit<TreeMove, "activeId">;

interface SortableTreeContextValue {
  readonly isDisabled: boolean;
  readonly isPending: boolean;
  readonly activeId: string | null;
  readonly dropTarget: TreeDropTarget | null;
  readonly registerHandle: (id: string, element: HTMLElement | null) => void;
}

const SortableTreeContext = createContext<SortableTreeContextValue | undefined>(
  undefined,
);

const useSortableTreeContext = () => {
  const context = useContext(SortableTreeContext);
  if (!context) throw new Error("SortableTreeProvider missing!");
  return context;
};

/**
 * A collapsed row opens when the pointer or the keyboard rests on the place
 * inside it for this time. Then its children are targets too.
 */
const SPRING_OPEN_DELAY_IN_MILLISECONDS = 700;

/**
 * The share of the height of a row, from its edge, where a keyboard move puts
 * the dragged handle for a place before or after the row
 */
const KEYBOARD_EDGE_OFFSET = 0.25;

/**
 * The default of dnd-kit scrolls the page as soon as the pointer is in the
 * outer fifth of its height, and fast. Then a row near the top or the bottom
 * of the window moves away before the pointer can rest on it. With this, only
 * the outer tenth scrolls, at half the speed. `x` keeps the default.
 */
const AUTO_SCROLL: AutoScrollOptions = {
  threshold: { x: 0.2, y: 0.1 },
  acceleration: 5,
};

/** The arrow keys go to the place above or below */
const KEYBOARD_STEPS: ReadonlyMap<string, number> = new Map([
  [KeyboardCode.Down, 1],
  [KeyboardCode.Up, -1],
]);

const getDrop = (
  model: TreeModel,
  activeId: string,
  slot: TreeDropSlot | null,
): TreeDrop | null => {
  if (!slot) return null;

  const target = toTreeDropTarget(model, activeId, slot);
  return target && { slot, target };
};

/**
 * A point in the row that shows the place: the keyboard sensor scrolls this
 * point into view. Each place has a different point, thus each keyboard move
 * is a move for dnd-kit.
 */
const getKeyboardPoint = (
  model: TreeModel,
  { id, position }: TreeDropTarget,
  rects: ReadonlyMap<
    string | number,
    { top: number; height: number; left: number }
  >,
) => {
  const levelRect = rects.get(id);
  const rowRect =
    position === TreeDropPosition.After
      ? rects.get(getLastVisibleRowId(model, id))
      : levelRect;
  if (!levelRect || !rowRect) return null;

  switch (position) {
    case TreeDropPosition.Before:
      return {
        x: levelRect.left,
        y: rowRect.top + rowRect.height * KEYBOARD_EDGE_OFFSET,
      };

    case TreeDropPosition.Inside:
      return { x: levelRect.left, y: rowRect.top + rowRect.height / 2 };

    case TreeDropPosition.After:
      return {
        x: levelRect.left,
        y: rowRect.top + rowRect.height * (1 - KEYBOARD_EDGE_OFFSET),
      };

    default:
      throw new Error(
        `Unknown tree drop position: ${position satisfies never}`,
      );
  }
};

interface ProviderProps extends TreeDropRules {
  /**
   * Required: without it, dnd-kit counts its ids on the server and in the
   * browser differently, and the hydration fails (see `FlowsTableClient`)
   */
  readonly id: string;
  readonly nodes: readonly SortableTreeNode[];
  /** Undefined: the page shows all children */
  readonly isExpanded?: (id: string) => boolean;
  /** Opens a collapsed row */
  readonly onExpand?: (id: string) => void;
  /** Keep it stable, see `useSortableList` */
  readonly getName: (id: string) => string;
  /** Not called when the node stays at its place */
  readonly onMove: (move: TreeMove) => Promise<void>;
  /** The tree shows no handles, for example for a reader */
  readonly isDisabled?: boolean;
  readonly children: ReactNode;
}

/**
 * Drag and drop for a nested list (`useSortableList` is for flat lists): a
 * node goes before, after or into a different node, also with the keyboard,
 * and screen readers hear each step. The rows do not move during a drag; a
 * line or a frame shows the place (`TreeDropIndicator`).
 *
 * The rows use `useSortableTreeItem()`.
 */
export const SortableTreeProvider = ({
  id,
  nodes,
  isExpanded,
  onExpand,
  maxDepth,
  canDrop,
  getName,
  onMove,
  isDisabled = false,
  children,
}: ProviderProps) => {
  const model = buildTreeModel(nodes, isExpanded);
  const rules: TreeDropRules = { maxDepth, canDrop };

  const [activeId, setActiveId] = useState<string | null>(null);
  const [drop, setDrop] = useState<TreeDrop | null>(null);
  const [keyboardSlot, setKeyboardSlot] = useState<TreeDropSlot | null>(null);
  const [isPending, startTransition] = useTransition();

  /**
   * The keyboard sensor keeps the coordinate getter of the pickup, and the
   * announcements of dnd-kit run before React renders the new state. Thus
   * both read refs.
   */
  const latestRef = useRef({ model, rules });
  useLayoutEffect(() => {
    latestRef.current = { model, rules };
  });
  const keyboardSlotRef = useRef<TreeDropSlot | null>(null);
  const dropRef = useRef<TreeDrop | null>(null);
  const announcedSlotRef = useRef<TreeDropSlot | null>(null);

  const handlesRef = useRef(new Map<string, HTMLElement>());
  const focusAfterMoveRef = useRef<string | null>(null);

  const registerHandle = (nodeId: string, element: HTMLElement | null) => {
    if (element) handlesRef.current.set(nodeId, element);
    else handlesRef.current.delete(nodeId);
  };

  /**
   * A move under a new parent mounts the row again when the page shows the
   * new tree, and the handle loses the focus that dnd-kit gave back to it
   */
  useEffect(() => {
    const movedId = focusAfterMoveRef.current;
    if (isPending || movedId === null) return;

    focusAfterMoveRef.current = null;
    const handle = handlesRef.current.get(movedId);
    if (handle && document.activeElement !== handle) handle.focus();
  }, [isPending]);

  const dropTarget = drop?.target ?? null;
  const springOpenId =
    dropTarget?.position === TreeDropPosition.Inside &&
    hasHiddenChildren(model, dropTarget.id)
      ? dropTarget.id
      : null;
  useEffect(() => {
    if (springOpenId === null || !onExpand) return;

    const timeout = setTimeout(
      () => onExpand(springOpenId),
      SPRING_OPEN_DELAY_IN_MILLISECONDS,
    );
    return () => clearTimeout(timeout);
  }, [springOpenId, onExpand]);

  const coordinateGetter: KeyboardCoordinateGetter = (
    event,
    { active, context, currentCoordinates },
  ) => {
    const step = KEYBOARD_STEPS.get(event.code);
    if (step === undefined) return undefined;
    event.preventDefault();

    const { model: currentModel, rules: currentRules } = latestRef.current;
    const draggedId = String(active);
    const slots = getKeyboardTreeDropSlots(
      currentModel,
      draggedId,
      currentRules,
    );
    const currentSlot =
      keyboardSlotRef.current ??
      getCurrentTreeDropSlot(currentModel, draggedId);
    const nextSlot =
      slots[
        slots.findIndex((slot) => isSameTreeDropSlot(slot, currentSlot)) + step
      ];
    const nextDrop = getDrop(currentModel, draggedId, nextSlot ?? null);
    if (!nextSlot || !nextDrop) return undefined;

    keyboardSlotRef.current = nextSlot;
    setKeyboardSlot(nextSlot);

    return (
      getKeyboardPoint(
        currentModel,
        nextDrop.target,
        context.droppableRects,
      ) ?? {
        x: currentCoordinates.x,
        y: currentCoordinates.y + step,
      }
    );
  };

  const sensors = useDragAndDropSensors(coordinateGetter);

  /**
   * A pointer gives its place by its position. The keyboard has no pointer
   * and uses the place of its last move.
   */
  const collisionDetection: CollisionDetection = ({
    active,
    droppableRects,
    pointerCoordinates,
  }) => {
    const draggedId = String(active.id);
    const slot = pointerCoordinates
      ? getPointerTreeDropSlot(
          model,
          draggedId,
          rules,
          pointerCoordinates,
          droppableRects,
        )
      : keyboardSlot;
    const collisionDrop = getDrop(model, draggedId, slot);

    return collisionDrop
      ? [{ id: collisionDrop.target.id, data: collisionDrop }]
      : [];
  };

  /**
   * A change of the tree during the drag, for example a refresh of the page,
   * can give the same place a different target
   */
  const setCurrentDrop = (nextDrop: TreeDrop | null) => {
    const currentDrop = dropRef.current;
    const isSame =
      nextDrop && currentDrop
        ? isSameTreeDropSlot(nextDrop.slot, currentDrop.slot) &&
          nextDrop.target.id === currentDrop.target.id &&
          nextDrop.target.position === currentDrop.target.position
        : nextDrop === currentDrop;
    if (isSame) return;

    dropRef.current = nextDrop;
    setDrop(nextDrop);
  };

  const handleDragStart = ({ active, activatorEvent }: DragStartEvent) => {
    const draggedId = String(active.id);
    const currentSlot = getCurrentTreeDropSlot(model, draggedId);
    const isKeyboard = activatorEvent instanceof KeyboardEvent;

    setActiveId(draggedId);
    keyboardSlotRef.current = isKeyboard ? currentSlot : null;
    setKeyboardSlot(keyboardSlotRef.current);
    announcedSlotRef.current = currentSlot;
    dropRef.current = null;
    setCurrentDrop(isKeyboard ? getDrop(model, draggedId, currentSlot) : null);
  };

  const handleDragMove = ({ collisions }: DragMoveEvent) =>
    setCurrentDrop((collisions?.[0]?.data as TreeDrop | undefined) ?? null);

  const resetDrag = () => {
    setActiveId(null);
    setDrop(null);
    setKeyboardSlot(null);
    keyboardSlotRef.current = null;
  };

  const handleDragEnd: DndContextProps["onDragEnd"] = ({
    active,
    activatorEvent,
  }) => {
    resetDrag();

    const draggedId = String(active.id);
    const finalDrop = dropRef.current;
    if (
      !finalDrop ||
      isSameTreeDropSlot(
        finalDrop.slot,
        getCurrentTreeDropSlot(model, draggedId),
      )
    )
      return;

    // Without this the node would seem to vanish into a closed row
    if (finalDrop.target.position === TreeDropPosition.Inside)
      onExpand?.(finalDrop.target.id);

    if (activatorEvent instanceof KeyboardEvent)
      focusAfterMoveRef.current = draggedId;
    startTransition(() => onMove({ activeId: draggedId, ...finalDrop }));
  };

  const describeSlot = (draggedId: string, slot: TreeDropSlot) => {
    const siblingIds = getSiblingIdsWithout(model, slot.parentId, draggedId);
    const previousId = siblingIds[slot.index - 1];
    if (previousId !== undefined) return `hinter "${getName(previousId)}"`;
    if (slot.parentId === null) return "ganz oben";
    if (siblingIds.length > 0)
      return `am Anfang von "${getName(slot.parentId)}"`;
    return `in "${getName(slot.parentId)}"`;
  };

  /** The refs keep the last place until the next pickup */
  const accessibility: DndContextProps["accessibility"] = {
    screenReaderInstructions: SCREEN_READER_INSTRUCTIONS,
    announcements: {
      onDragStart: ({ active }) =>
        `"${getName(String(active.id))}" aufgenommen.`,
      onDragMove: ({ active }) => {
        const draggedId = String(active.id);
        const slot = dropRef.current?.slot ?? null;
        if (isSameTreeDropSlot(slot, announcedSlotRef.current))
          return undefined;
        announcedSlotRef.current = slot;

        const name = getName(draggedId);
        if (!slot) return `Hier kann "${name}" nicht abgelegt werden.`;
        if (isSameTreeDropSlot(slot, getCurrentTreeDropSlot(model, draggedId)))
          return `"${name}" ist wieder an der ursprünglichen Stelle.`;
        return `"${name}" ist jetzt ${describeSlot(draggedId, slot)}.`;
      },
      onDragOver: () => undefined,
      onDragEnd: ({ active }) => {
        const draggedId = String(active.id);
        const slot = dropRef.current?.slot;
        const name = getName(draggedId);
        if (
          !slot ||
          isSameTreeDropSlot(slot, getCurrentTreeDropSlot(model, draggedId))
        )
          return `"${name}" abgelegt. Die Reihenfolge bleibt gleich.`;
        return `"${name}" ${describeSlot(draggedId, slot)} abgelegt.`;
      },
      onDragCancel: () =>
        "Verschieben abgebrochen. Die Reihenfolge bleibt gleich.",
    },
  };

  const contextValue: SortableTreeContextValue = {
    isDisabled,
    isPending,
    activeId,
    dropTarget,
    registerHandle,
  };

  return (
    <DndContext
      id={id}
      sensors={sensors}
      autoScroll={AUTO_SCROLL}
      accessibility={accessibility}
      collisionDetection={collisionDetection}
      onDragStart={handleDragStart}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
      onDragCancel={resetDrag}
    >
      <SortableTreeContext value={contextValue}>{children}</SortableTreeContext>
    </DndContext>
  );
};

/** For the frame of the whole tree */
export const useSortableTreeStatus = () => {
  const { isPending, activeId } = useSortableTreeContext();
  return { isPending, isDragging: activeId !== null };
};

/**
 * Put `rowRef` on the row (without its children): its rectangle decides the
 * place under the pointer. Spread `handleProps` on a `DragHandle`.
 */
export const useSortableTreeItem = (id: string) => {
  const { isDisabled, isPending, activeId, dropTarget, registerHandle } =
    useSortableTreeContext();
  const {
    attributes,
    listeners,
    setNodeRef: setHandleNodeRef,
    setActivatorNodeRef,
  } = useDraggable({
    id,
    disabled: isDisabled || isPending,
    attributes: SORTABLE_HANDLE_ATTRIBUTES,
  });
  const { setNodeRef: rowRef } = useDroppable({ id, disabled: isDisabled });

  return {
    rowRef,
    handleProps: {
      ...attributes,
      ...listeners,
      ref: (element: HTMLButtonElement | null) => {
        setHandleNodeRef(element);
        setActivatorNodeRef(element);
        registerHandle(id, element);
      },
    },
    isDragging: activeId === id,
    dropPosition: dropTarget?.id === id ? dropTarget.position : null,
  };
};

interface IndicatorProps {
  /** `dropPosition` of `useSortableTreeItem` */
  readonly position: TreeDropPosition | null;
  /**
   * Put one indicator into the row (for "before" and "inside") and one with
   * `atBlockEnd` at the end of the block of the row, after its children (for
   * "after")
   */
  readonly atBlockEnd?: boolean;
}

/** The place of a drop. The parent needs `relative`. */
export const TreeDropIndicator = ({
  position,
  atBlockEnd = false,
}: IndicatorProps) => {
  if (position === null || (position === TreeDropPosition.After) !== atBlockEnd)
    return null;

  return (
    <span
      aria-hidden
      className={clsx("pointer-events-none absolute z-10", {
        "inset-x-0 top-0 h-0.5 -translate-y-1/2 rounded-full bg-green-500":
          position === TreeDropPosition.Before,
        "inset-x-0 bottom-0 h-0.5 translate-y-1/2 rounded-full bg-green-500":
          position === TreeDropPosition.After,
        "inset-0 rounded-secondary bg-green-500/15 ring-2 ring-green-500 ring-inset":
          position === TreeDropPosition.Inside,
      })}
    />
  );
};
