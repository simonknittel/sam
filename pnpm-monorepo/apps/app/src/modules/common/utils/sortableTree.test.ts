import { describe, expect, test } from "vitest";
import {
  buildTreeModel,
  getKeyboardTreeDropSlots,
  getPointerTreeDropSlot,
  moveTreeNode,
  toTreeDropTarget,
  TreeDropPosition,
  type SortableTreeNode,
  type TreeRowRect,
} from "./sortableTree";

const node = (
  id: string,
  children: SortableTreeNode[] = [],
): SortableTreeNode => ({ id, children });

/**
 * A
 *   A1
 *     A1a
 *   A2
 * B
 * C
 */
const TREE = [
  node("A", [node("A1", [node("A1a")]), node("A2")]),
  node("B"),
  node("C"),
];

const ROW_HEIGHT = 20;
const INDENTATION = 20;

/** The rows from the top of the page, each row indented by its level */
const RECTS = new Map<string, TreeRowRect>(
  (
    [
      ["A", 1],
      ["A1", 2],
      ["A1a", 3],
      ["A2", 2],
      ["B", 1],
      ["C", 1],
    ] as const
  ).map(([id, level], index) => [
    id,
    {
      top: index * ROW_HEIGHT,
      bottom: (index + 1) * ROW_HEIGHT,
      left: (level - 1) * INDENTATION,
    },
  ]),
);

const model = buildTreeModel(TREE);

describe("getKeyboardTreeDropSlots", () => {
  test("lists each place one time, from the top to the bottom", () => {
    expect(getKeyboardTreeDropSlots(model, "C", {})).toEqual([
      { parentId: null, index: 0 },
      { parentId: "A", index: 0 },
      { parentId: "A1", index: 0 },
      { parentId: "A1a", index: 0 },
      { parentId: "A1", index: 1 },
      { parentId: "A", index: 1 },
      { parentId: "A2", index: 0 },
      { parentId: "A", index: 2 },
      { parentId: null, index: 1 },
      { parentId: "B", index: 0 },
      { parentId: null, index: 2 },
    ]);
  });

  test("leaves out the places below the node itself and the places that the node with its children makes too deep", () => {
    expect(getKeyboardTreeDropSlots(model, "A1", { maxDepth: 3 })).toEqual([
      { parentId: null, index: 0 },
      { parentId: "A", index: 0 },
      { parentId: "A", index: 1 },
      { parentId: null, index: 1 },
      { parentId: "B", index: 0 },
      { parentId: null, index: 2 },
      { parentId: "C", index: 0 },
      { parentId: null, index: 3 },
    ]);
  });

  test("leaves out the places that the rule of the app refuses", () => {
    expect(
      getKeyboardTreeDropSlots(model, "C", {
        canDrop: (slot) => slot.parentId !== null,
      }),
    ).not.toContainEqual(expect.objectContaining({ parentId: null }));
  });

  test("a collapsed row offers no places between its children", () => {
    const collapsedModel = buildTreeModel(TREE, (id) => id !== "A");

    expect(getKeyboardTreeDropSlots(collapsedModel, "C", {})).toEqual([
      { parentId: null, index: 0 },
      { parentId: "A", index: 0 },
      { parentId: null, index: 1 },
      { parentId: "B", index: 0 },
      { parentId: null, index: 2 },
    ]);
  });
});

describe("getPointerTreeDropSlot", () => {
  const slotAt = (x: number, y: number, maxDepth?: number, activeId = "C") =>
    getPointerTreeDropSlot(model, activeId, { maxDepth }, { x, y }, RECTS);

  test("the top edge of a row puts the node before it, the middle into it and the bottom edge after it", () => {
    expect(slotAt(100, 82)).toEqual({ parentId: null, index: 1 });
    expect(slotAt(100, 90)).toEqual({ parentId: "B", index: 0 });
    expect(slotAt(100, 98)).toEqual({ parentId: null, index: 2 });
  });

  test("a row with visible children puts the node into it everywhere below its top edge", () => {
    expect(slotAt(100, 4)).toEqual({ parentId: null, index: 0 });
    expect(slotAt(100, 7)).toEqual({ parentId: "A", index: 0 });
    expect(slotAt(100, 19)).toEqual({ parentId: "A", index: 0 });
  });

  test("below the last row of a block the indentation of the pointer chooses the level", () => {
    expect(slotAt(50, 58)).toEqual({ parentId: "A1", index: 1 });
    expect(slotAt(25, 58)).toEqual({ parentId: "A", index: 1 });
    expect(slotAt(25, 78)).toEqual({ parentId: "A", index: 2 });
    expect(slotAt(5, 78)).toEqual({ parentId: null, index: 1 });
  });

  test("a row that the depth limit closes splits into before and after", () => {
    expect(slotAt(100, 68, 3, "A1")).toEqual({ parentId: "A", index: 0 });
    expect(slotAt(100, 72, 3, "A1")).toEqual({ parentId: "A", index: 1 });
  });

  test("a pointer between rows or outside the tree uses the nearest row, and below a block its outermost level", () => {
    const rectsWithGap = new Map(RECTS);
    rectsWithGap.set("B", { top: 90, bottom: 110, left: 0 });
    rectsWithGap.set("C", { top: 110, bottom: 130, left: 0 });

    expect(
      getPointerTreeDropSlot(model, "C", {}, { x: 50, y: 83 }, rectsWithGap),
    ).toEqual({ parentId: null, index: 1 });
    expect(slotAt(100, -10)).toEqual({ parentId: null, index: 0 });
    expect(slotAt(100, 300, undefined, "A2")).toEqual({
      parentId: null,
      index: 3,
    });
  });

  test("the node cannot go below itself", () => {
    expect(slotAt(50, 50, undefined, "A")).toBeNull();
  });
});

test("toTreeDropTarget shows the first place and each place of a collapsed parent inside the parent, else before the following sibling or after the last sibling", () => {
  expect(toTreeDropTarget(model, "C", { parentId: "A", index: 0 })).toEqual({
    id: "A",
    position: TreeDropPosition.Inside,
  });
  expect(toTreeDropTarget(model, "C", { parentId: "A", index: 1 })).toEqual({
    id: "A2",
    position: TreeDropPosition.Before,
  });
  expect(toTreeDropTarget(model, "C", { parentId: null, index: 1 })).toEqual({
    id: "B",
    position: TreeDropPosition.Before,
  });
  expect(toTreeDropTarget(model, "C", { parentId: null, index: 2 })).toEqual({
    id: "B",
    position: TreeDropPosition.After,
  });
  expect(toTreeDropTarget(model, "C", { parentId: "A1a", index: 0 })).toEqual({
    id: "A1a",
    position: TreeDropPosition.Inside,
  });
  expect(
    toTreeDropTarget(
      buildTreeModel(TREE, (id) => id !== "A"),
      "C",
      {
        parentId: "A",
        index: 0,
      },
    ),
  ).toEqual({ id: "A", position: TreeDropPosition.Inside });
});

test("moveTreeNode moves the node with its children", () => {
  expect(moveTreeNode(TREE, "A1", { parentId: null, index: 1 })).toEqual([
    node("A", [node("A2")]),
    node("A1", [node("A1a")]),
    node("B"),
    node("C"),
  ]);
});
