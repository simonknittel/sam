import { expect, type Locator } from "@playwright/test";
import {
  ACTIVATION_MOVE,
  boundingBoxOf,
  dragNarration,
  expectDragging,
  expectDropped,
} from "./sortable-list";

export enum TreeDropZone {
  /** The top edge of the row */
  Before = "before",
  /** The middle of the row */
  Inside = "inside",
  /** The bottom edge of the row */
  After = "after",
}

/** The keys that move a picked-up node to the place above or below */
export enum TreeMoveKey {
  Down = "ArrowDown",
  Up = "ArrowUp",
}

/** The share of the height of a row from its edge, inside the edge zone */
const EDGE_OFFSET = 0.1;

const ZONE_OFFSETS: Readonly<Record<TreeDropZone, number>> = {
  [TreeDropZone.Before]: EDGE_OFFSET,
  [TreeDropZone.Inside]: 0.5,
  [TreeDropZone.After]: 1 - EDGE_OFFSET,
};

/**
 * Drags the node of the handle onto a zone of the target row. The rows do not
 * move during the drag, thus the target keeps its box.
 */
export const dragInTreeByMouse = async (
  handle: Locator,
  targetRow: Locator,
  zone: TreeDropZone,
) => {
  const page = handle.page();
  const handleBox = await boundingBoxOf(handle);
  const targetBox = await boundingBoxOf(targetRow);
  const startX = handleBox.x + handleBox.width / 2;
  const startY = handleBox.y + handleBox.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + ACTIVATION_MOVE, startY, { steps: 5 });
  await expectDragging(handle);

  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height * ZONE_OFFSETS[zone],
    { steps: 10 },
  );
  await page.mouse.up();
  await expectDropped(handle);
};

/**
 * Picks the node up with the keyboard and moves it one place for each key.
 * Gives the narration after each key; each key waits until dnd-kit told the
 * new place.
 */
export const moveInTreeByKeyboard = async (
  handle: Locator,
  keys: readonly TreeMoveKey[],
) => {
  const page = handle.page();
  await handle.focus();

  await page.keyboard.press("Space");
  await expectDragging(handle);

  const narrations: string[] = [];
  for (const key of keys) {
    const previousNarration = await dragNarration(page);
    await page.keyboard.press(key);
    await expect.poll(() => dragNarration(page)).not.toBe(previousNarration);
    narrations.push(await dragNarration(page));
  }

  return narrations;
};

/** Drops the node that the keyboard holds */
export const dropByKeyboard = async (handle: Locator) => {
  await handle.page().keyboard.press("Space");
  await expectDropped(handle);
};
