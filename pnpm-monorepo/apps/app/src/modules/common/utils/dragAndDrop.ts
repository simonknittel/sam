"use client";

import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type KeyboardCoordinateGetter,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";

/**
 * Give these attributes to `useSortable()` or `useDraggable()`. Screen readers
 * then call the handle "Ziehgriff" and not "sortable" or "draggable".
 */
export const SORTABLE_HANDLE_ATTRIBUTES = { roleDescription: "Ziehgriff" };

export const SCREEN_READER_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Drücke die Leertaste, um das Element aufzunehmen. Verschiebe es mit den Pfeiltasten. Drücke die Leertaste noch einmal, um es abzulegen, oder Escape, um abzubrechen.",
};

/**
 * The pointer must move this number of pixels before a drag starts. Thus a
 * click on a handle, a link or a button in the row stays a click.
 */
const POINTER_ACTIVATION_DISTANCE = 8;

/**
 * The sensors of the pointer (mouse, touch and pen) and of the keyboard. A
 * keyboard move scrolls the page smoothly, unless the user prefers reduced
 * motion.
 */
export const useDragAndDropSensors = (
  coordinateGetter: KeyboardCoordinateGetter,
) => {
  const prefersReducedMotion = useMediaQuery(
    "(prefers-reduced-motion: reduce)",
    { defaultMatches: false },
  );

  return useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: POINTER_ACTIVATION_DISTANCE },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter,
      scrollBehavior: prefersReducedMotion ? "auto" : "smooth",
    }),
  );
};
