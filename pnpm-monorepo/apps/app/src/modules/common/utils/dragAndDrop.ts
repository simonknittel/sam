"use client";

import { useMediaQuery } from "@base-ui/react/unstable-use-media-query";
import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type AutoScrollOptions,
  type KeyboardCoordinateGetter,
  type KeyboardSensorProps,
  type ScreenReaderInstructions,
  type SensorInstance,
} from "@dnd-kit/core";
import { getWindow } from "@dnd-kit/utilities";

/**
 * Give these attributes to `useSortable()` or `useDraggable()`. Screen readers
 * then call the handle "Ziehgriff" and not "sortable" or "draggable".
 */
export const SORTABLE_HANDLE_ATTRIBUTES = { roleDescription: "Ziehgriff" };

/**
 * The default of dnd-kit scrolls the page as soon as the pointer is in the
 * outer fifth of its height, and fast. Then a row near the top or the bottom
 * of the window moves away before the pointer can rest on it. With this, only
 * the outer tenth scrolls, at half the speed. `x` keeps the default.
 */
export const DRAG_AND_DROP_AUTO_SCROLL: AutoScrollOptions = {
  threshold: { x: 0.2, y: 0.1 },
  acceleration: 5,
};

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
 * The keyboard sensor of dnd-kit listens for the keys of a drag only after a
 * timeout from the pickup. The browser handles a waiting key before a timeout,
 * thus a key that the user presses while a slow device still renders the
 * pickup would be lost. This sensor holds these keys and sends them again, in
 * their sequence, when dnd-kit listens. The browser does not do the default
 * action of a held key; dnd-kit also prevents it for the keys of a drag.
 */
class KeyboardSensorWithoutLostKeys implements SensorInstance {
  static readonly activators = KeyboardSensor.activators;

  private readonly sensor: KeyboardSensor;

  constructor(props: KeyboardSensorProps) {
    const ownerWindow = getWindow(props.event.target);
    const heldKeys: KeyboardEvent[] = [];
    const holdKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      heldKeys.push(event);
    };
    // The window gets each key first, in the capture phase
    ownerWindow.addEventListener("keydown", holdKey, { capture: true });

    this.sensor = new KeyboardSensor(props);

    // Timeouts with the same delay run in their sequence: dnd-kit listens now
    setTimeout(() => {
      ownerWindow.removeEventListener("keydown", holdKey, { capture: true });
      for (const key of heldKeys)
        key.target?.dispatchEvent(new KeyboardEvent("keydown", key));
    });
  }

  get autoScrollEnabled() {
    return this.sensor.autoScrollEnabled;
  }
}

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
    useSensor(KeyboardSensorWithoutLostKeys, {
      coordinateGetter,
      scrollBehavior: prefersReducedMotion ? "auto" : "smooth",
    }),
  );
};
