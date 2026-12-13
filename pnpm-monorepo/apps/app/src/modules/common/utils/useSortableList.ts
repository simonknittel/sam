"use client";

import type {
  Active,
  DndContextProps,
  Over,
  UniqueIdentifier,
} from "@dnd-kit/core";
import {
  hasSortableData,
  sortableKeyboardCoordinates,
} from "@dnd-kit/sortable";
import {
  DRAG_AND_DROP_AUTO_SCROLL,
  SCREEN_READER_INSTRUCTIONS,
  useDragAndDropSensors,
} from "./dragAndDrop";

const describePosition = (entry: Active | Over) => {
  if (!hasSortableData(entry)) return "an einer unbekannten Position";

  const { index, items } = entry.data.current.sortable;
  return `auf Position ${index + 1} von ${items.length}`;
};

const createAccessibility = (
  getName: (id: UniqueIdentifier) => string,
): NonNullable<DndContextProps["accessibility"]> => {
  /**
   * Right after the pickup, dnd-kit tells that the entry is over itself. That
   * message would replace the pickup message before a screen reader reads it,
   * thus the list does not send it.
   */
  let isFirstOverAfterPickup = false;

  return {
    screenReaderInstructions: SCREEN_READER_INSTRUCTIONS,
    announcements: {
      onDragStart: ({ active }) => {
        isFirstOverAfterPickup = true;
        return `"${getName(active.id)}" ${describePosition(active)} aufgenommen.`;
      },
      onDragOver: ({ active, over }) => {
        const isPickupEcho = isFirstOverAfterPickup && over?.id === active.id;
        isFirstOverAfterPickup = false;
        if (isPickupEcho) return undefined;

        if (!over) return `"${getName(active.id)}" ist außerhalb der Liste.`;
        return `"${getName(active.id)}" ist jetzt ${describePosition(over)}.`;
      },
      onDragEnd: ({ active, over }) => {
        if (!over)
          return `"${getName(active.id)}" abgelegt. Die Reihenfolge bleibt gleich.`;
        return `"${getName(active.id)}" ${describePosition(over)} abgelegt.`;
      },
      onDragCancel: ({ active }) =>
        `Verschieben abgebrochen. "${getName(active.id)}" ist wieder ${describePosition(active)}.`,
    },
  };
};

/**
 * Drag and drop for a flat list. `SortableTreeProvider` is for nested lists.
 *
 * Keep `getName` stable. A component that the React Compiler compiles does this
 * by itself. A new function makes a new configuration, which forgets the state
 * of a running drag.
 */
export const useSortableList = (getName: (id: UniqueIdentifier) => string) => {
  const sensors = useDragAndDropSensors(sortableKeyboardCoordinates);
  const accessibility = createAccessibility(getName);

  return { sensors, accessibility, autoScroll: DRAG_AND_DROP_AUTO_SCROLL };
};
