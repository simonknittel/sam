export enum TreeDropPosition {
  Before = "before",
  After = "after",
  /** As the first child */
  Inside = "inside",
}

export interface SortableTreeNode {
  readonly id: string;
  readonly children: readonly SortableTreeNode[];
}

/** The node that the moved node goes before, after or into */
export interface TreeDropTarget {
  readonly id: string;
  readonly position: TreeDropPosition;
}

/**
 * A place in the tree. Different targets can give the same place, for
 * example "after A" and "before B" when B follows A.
 */
export interface TreeDropSlot {
  /** Null on the top level */
  readonly parentId: string | null;
  /** The index among the siblings without the moved node */
  readonly index: number;
}

export interface TreeMove {
  readonly activeId: string;
  /** Where the page showed the place */
  readonly target: TreeDropTarget;
  readonly slot: TreeDropSlot;
}

export interface TreeDropRules {
  /** The most levels of the tree. Undefined: no limit. */
  readonly maxDepth?: number;
  /** A rule of the app, in addition to the depth and the cycles */
  readonly canDrop?: (
    slot: TreeDropSlot,
    active: { readonly id: string; readonly parentId: string | null },
  ) => boolean;
}

interface TreeNodeInfo {
  readonly parentId: string | null;
  /** 1 on the top level */
  readonly level: number;
  readonly childIds: readonly string[];
  /** The levels of the node and its descendants: 1 without children */
  readonly subtreeDepth: number;
  /** The page shows the children of the node */
  readonly showsChildren: boolean;
}

export interface TreeModel {
  readonly rootIds: readonly string[];
  readonly nodes: ReadonlyMap<string, TreeNodeInfo>;
  /** The rows that the page shows, from the top to the bottom */
  readonly visibleIds: readonly string[];
}

/** The rectangle of a row on the page, in the coordinates of the viewport */
export interface TreeRowRect {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
}

/** The rectangles of the rows that the page shows */
interface TreeRowRects {
  get(id: string): TreeRowRect | undefined;
}

interface TreePoint {
  readonly x: number;
  readonly y: number;
}

/**
 * @param isExpanded False for a node whose children the page hides. The
 *   descendants of a hidden node are hidden too.
 */
export const buildTreeModel = (
  roots: readonly SortableTreeNode[],
  isExpanded: (id: string) => boolean = () => true,
): TreeModel => {
  const nodes = new Map<string, TreeNodeInfo>();
  const visibleIds: string[] = [];

  const visit = (
    node: SortableTreeNode,
    parentId: string | null,
    level: number,
    isVisible: boolean,
  ): number => {
    const showsChildren =
      isVisible && node.children.length > 0 && isExpanded(node.id);
    if (isVisible) visibleIds.push(node.id);

    const childDepths = node.children.map((child) =>
      visit(child, node.id, level + 1, showsChildren),
    );
    const subtreeDepth = 1 + Math.max(0, ...childDepths);

    nodes.set(node.id, {
      parentId,
      level,
      childIds: node.children.map((child) => child.id),
      subtreeDepth,
      showsChildren,
    });

    return subtreeDepth;
  };

  for (const root of roots) visit(root, null, 1, true);

  return { rootIds: roots.map((root) => root.id), nodes, visibleIds };
};

const getNode = (model: TreeModel, id: string) => {
  const node = model.nodes.get(id);
  if (!node) throw new Error(`The tree has no node ${id}`);
  return node;
};

const getChildIds = (model: TreeModel, parentId: string | null) =>
  parentId === null ? model.rootIds : getNode(model, parentId).childIds;

/** The children of a parent, without the moved node */
export const getSiblingIdsWithout = (
  model: TreeModel,
  parentId: string | null,
  activeId: string,
) => getChildIds(model, parentId).filter((id) => id !== activeId);

const isDescendantOrSelf = (
  model: TreeModel,
  id: string,
  ancestorId: string,
) => {
  for (
    let currentId: string | null = id;
    currentId !== null;
    currentId = getNode(model, currentId).parentId
  )
    if (currentId === ancestorId) return true;

  return false;
};

export const getCurrentTreeDropSlot = (
  model: TreeModel,
  activeId: string,
): TreeDropSlot => {
  const { parentId } = getNode(model, activeId);
  return {
    parentId,
    index: getChildIds(model, parentId).indexOf(activeId),
  };
};

/** "Before" and "after" the moved node itself give its current place */
const toTreeDropSlot = (
  model: TreeModel,
  activeId: string,
  { id, position }: TreeDropTarget,
): TreeDropSlot => {
  if (position === TreeDropPosition.Inside) return { parentId: id, index: 0 };
  if (id === activeId) return getCurrentTreeDropSlot(model, activeId);

  const { parentId } = getNode(model, id);
  const index = getSiblingIdsWithout(model, parentId, activeId).indexOf(id);

  return {
    parentId,
    index: position === TreeDropPosition.Before ? index : index + 1,
  };
};

/**
 * The target that shows the place on the page: inside the parent for its first
 * place and for a parent that hides its children, else before the sibling that
 * follows or after the last sibling. Null for the top level without other
 * nodes.
 */
export const toTreeDropTarget = (
  model: TreeModel,
  activeId: string,
  { parentId, index }: TreeDropSlot,
): TreeDropTarget | null => {
  if (
    parentId !== null &&
    (index === 0 || !getNode(model, parentId).showsChildren)
  )
    return { id: parentId, position: TreeDropPosition.Inside };

  const siblingIds = getSiblingIdsWithout(model, parentId, activeId);
  const followingId = siblingIds[index];
  if (followingId !== undefined)
    return { id: followingId, position: TreeDropPosition.Before };

  const lastId = siblingIds.at(-1);
  return lastId === undefined
    ? null
    : { id: lastId, position: TreeDropPosition.After };
};

export const isSameTreeDropSlot = (
  first: TreeDropSlot | null,
  second: TreeDropSlot | null,
) =>
  first === second ||
  (first !== null &&
    second !== null &&
    first.parentId === second.parentId &&
    first.index === second.index);

const isTreeDropSlotAllowed = (
  model: TreeModel,
  activeId: string,
  slot: TreeDropSlot,
  { maxDepth, canDrop }: TreeDropRules,
) => {
  // A node below itself would leave the tree
  if (
    slot.parentId !== null &&
    isDescendantOrSelf(model, slot.parentId, activeId)
  )
    return false;

  const active = getNode(model, activeId);
  const parentLevel =
    slot.parentId === null ? 0 : getNode(model, slot.parentId).level;
  if (maxDepth !== undefined && parentLevel + active.subtreeDepth > maxDepth)
    return false;

  return canDrop?.(slot, { id: activeId, parentId: active.parentId }) ?? true;
};

enum RowZone {
  Top = "top",
  Middle = "middle",
  Bottom = "bottom",
}

const ZONE_CENTERS: Readonly<Record<RowZone, number>> = {
  [RowZone.Top]: 0,
  [RowZone.Middle]: 0.5,
  [RowZone.Bottom]: 1,
};

interface RowCandidate {
  readonly zone: RowZone;
  readonly slot: TreeDropSlot;
  /** The node whose indentation the place has */
  readonly levelId: string;
}

/**
 * The places that a row offers, from the top to the bottom. A row with visible
 * children offers no place after it: the place after its block is at the
 * bottom of its last visible row. Below a row without visible children, the
 * row and each ancestor whose block ends there offer a place after them, the
 * deepest first.
 */
const getRowCandidates = (
  model: TreeModel,
  activeId: string,
  rowId: string,
): RowCandidate[] => {
  const candidates: RowCandidate[] = [
    {
      zone: RowZone.Top,
      slot: toTreeDropSlot(model, activeId, {
        id: rowId,
        position: TreeDropPosition.Before,
      }),
      levelId: rowId,
    },
    {
      zone: RowZone.Middle,
      slot: { parentId: rowId, index: 0 },
      levelId: rowId,
    },
  ];
  if (getNode(model, rowId).showsChildren) return candidates;

  for (
    let currentId: string | null = rowId;
    currentId !== null;
    currentId = getNode(model, currentId).parentId
  ) {
    candidates.push({
      zone: RowZone.Bottom,
      slot: toTreeDropSlot(model, activeId, {
        id: currentId,
        position: TreeDropPosition.After,
      }),
      levelId: currentId,
    });

    const { parentId } = getNode(model, currentId);
    if (getChildIds(model, parentId).at(-1) !== currentId) break;
  }

  return candidates;
};

/**
 * The places in the order of the keyboard moves: from the top to the bottom
 * of the page, each place one time.
 */
export const getKeyboardTreeDropSlots = (
  model: TreeModel,
  activeId: string,
  rules: TreeDropRules,
): TreeDropSlot[] => {
  const slots: TreeDropSlot[] = [];

  for (const rowId of model.visibleIds)
    for (const { slot } of getRowCandidates(model, activeId, rowId))
      if (
        !slots.some((known) => isSameTreeDropSlot(known, slot)) &&
        isTreeDropSlotAllowed(model, activeId, slot, rules)
      )
        slots.push(slot);

  return slots;
};

/**
 * The share of the height of a row, from its edge, for the place before or
 * after it when the row also offers the place inside it. The rest of the row
 * is for the place inside it.
 */
const EDGE_ZONE_SHARE = 0.25;

const findNearestRow = (
  model: TreeModel,
  pointerY: number,
  rects: TreeRowRects,
) => {
  let nearest: { id: string; rect: TreeRowRect; distance: number } | null =
    null;

  for (const id of model.visibleIds) {
    const rect = rects.get(id);
    if (!rect) continue;

    const distance = Math.max(rect.top - pointerY, pointerY - rect.bottom, 0);
    if (!nearest || distance < nearest.distance)
      nearest = { id, rect, distance };
  }

  return nearest;
};

/**
 * Without the place inside, the halves of the row give the places before and
 * after it. Without a place after the row, the place inside goes to the
 * bottom edge.
 */
const getPointerZone = (ratio: number, offeredZones: ReadonlySet<RowZone>) => {
  if (!offeredZones.has(RowZone.Middle))
    return ratio < 0.5 ? RowZone.Top : RowZone.Bottom;
  if (ratio < EDGE_ZONE_SHARE) return RowZone.Top;
  if (ratio > 1 - EDGE_ZONE_SHARE && offeredZones.has(RowZone.Bottom))
    return RowZone.Bottom;
  return RowZone.Middle;
};

const findNearestZone = (zones: ReadonlySet<RowZone>, ratio: number) =>
  [...zones].reduce<RowZone | null>(
    (nearest, zone) =>
      nearest === null ||
      Math.abs(ZONE_CENTERS[zone] - ratio) <
        Math.abs(ZONE_CENTERS[nearest] - ratio)
        ? zone
        : nearest,
    null,
  );

/**
 * Of the places below a row, the deepest one whose indentation starts left
 * of the pointer. Left of all of them, or with the pointer below the row
 * (between two blocks or below the tree): the outermost one.
 */
const pickByIndentation = (
  candidates: readonly RowCandidate[],
  pointer: TreePoint,
  rowRect: TreeRowRect,
  rects: TreeRowRects,
) =>
  (pointer.y <= rowRect.bottom
    ? candidates.find(
        ({ levelId }) => (rects.get(levelId)?.left ?? Infinity) <= pointer.x,
      )
    : undefined) ?? candidates.at(-1);

/**
 * The place under the pointer. The top edge of a row puts the node before it,
 * the middle into it (as the first child) and the bottom edge after it. A row
 * with visible children has no bottom edge: the place inside it goes down to
 * its bottom. At the bottom of the last row of a block, the horizontal
 * position of the pointer chooses the level. A zone without an allowed place
 * gives the nearest allowed zone of the same row.
 *
 * @param rects The rows that the page shows; a row without a rectangle is
 *   ignored
 */
export const getPointerTreeDropSlot = (
  model: TreeModel,
  activeId: string,
  rules: TreeDropRules,
  pointer: TreePoint,
  rects: TreeRowRects,
): TreeDropSlot | null => {
  const row = findNearestRow(model, pointer.y, rects);
  if (!row) return null;

  const height = row.rect.bottom - row.rect.top;
  const ratio =
    height > 0
      ? Math.min(1, Math.max(0, (pointer.y - row.rect.top) / height))
      : 0.5;

  const candidates = getRowCandidates(model, activeId, row.id).filter(
    ({ slot }) => isTreeDropSlotAllowed(model, activeId, slot, rules),
  );
  const offeredZones = new Set(candidates.map((candidate) => candidate.zone));
  const zone = getPointerZone(ratio, offeredZones);
  const chosenZone = offeredZones.has(zone)
    ? zone
    : findNearestZone(offeredZones, ratio);

  return (
    pickByIndentation(
      candidates.filter((candidate) => candidate.zone === chosenZone),
      pointer,
      row.rect,
      rects,
    )?.slot ?? null
  );
};

/** The node has children, but the page does not show them */
export const hasHiddenChildren = (model: TreeModel, id: string) => {
  const node = getNode(model, id);
  return node.childIds.length > 0 && !node.showsChildren;
};

/** The row at the bottom of the visible block of a node */
export const getLastVisibleRowId = (model: TreeModel, id: string): string => {
  const node = getNode(model, id);
  const lastChildId = node.childIds.at(-1);
  if (!node.showsChildren || lastChildId === undefined) return id;
  return getLastVisibleRowId(model, lastChildId);
};

const findTreeNode = (
  nodes: readonly SortableTreeNode[],
  id: string,
): SortableTreeNode | undefined => {
  for (const node of nodes) {
    if (node.id === id) return node;

    const descendant = findTreeNode(node.children, id);
    if (descendant) return descendant;
  }

  return undefined;
};

/** The moved node keeps its children */
export const moveTreeNode = (
  roots: readonly SortableTreeNode[],
  activeId: string,
  { parentId, index }: TreeDropSlot,
): SortableTreeNode[] => {
  const activeNode = findTreeNode(roots, activeId);
  if (!activeNode) throw new Error(`The tree has no node ${activeId}`);

  const rebuild = (
    nodes: readonly SortableTreeNode[],
    nodesParentId: string | null,
  ): SortableTreeNode[] => {
    const siblings = nodes.filter((node) => node.id !== activeId);
    const rebuiltSiblings: SortableTreeNode[] = siblings.map((node) => ({
      id: node.id,
      children: rebuild(node.children, node.id),
    }));

    return nodesParentId === parentId
      ? rebuiltSiblings.toSpliced(index, 0, activeNode)
      : rebuiltSiblings;
  };

  return rebuild(roots, null);
};
