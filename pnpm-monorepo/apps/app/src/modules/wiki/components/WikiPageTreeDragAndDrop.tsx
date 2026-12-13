"use client";

import { runAction } from "@/modules/actions/utils/runAction";
import { SortableTreeProvider } from "@/modules/common/components/SortableTree";
import {
  TreeDropPosition,
  type TreeDropRules,
  type TreeMove,
} from "@/modules/common/utils/sortableTree";
import { WikiPageDropPosition } from "@sam-monorepo/domain";
import type { WikiTreeNode } from "@sam-monorepo/wiki-editor/helpers";
import type { ReactNode } from "react";
import { updateWikiPagePosition } from "../actions/updateWikiPagePosition";
import { useWikiPageHrefMode } from "./WikiPageHrefModeProvider";
import { useWikiPageTreeCollapse } from "./WikiPageTreeCollapseProvider";

const WIKI_PAGE_DROP_POSITIONS: Readonly<
  Record<TreeDropPosition, WikiPageDropPosition>
> = {
  [TreeDropPosition.Before]: WikiPageDropPosition.Before,
  [TreeDropPosition.After]: WikiPageDropPosition.After,
  [TreeDropPosition.Inside]: WikiPageDropPosition.Inside,
};

const collectPages = (
  nodes: readonly WikiTreeNode[],
): [string, WikiTreeNode][] =>
  nodes.flatMap((node) => [[node.id, node], ...collectPages(node.children)]);

interface Props {
  readonly nodes: readonly WikiTreeNode[];
  /** See `canCreateTopLevelWikiPage` */
  readonly canCreateTopLevel: boolean;
  readonly children: ReactNode;
}

/**
 * Drag and drop of the sidebar tree. The server checks the move again: a page
 * cannot go below itself or out of its container.
 */
export const WikiPageTreeDragAndDrop = ({
  nodes,
  canCreateTopLevel,
  children,
}: Props) => {
  const { rootPageId } = useWikiPageHrefMode();
  const { isExpanded, expand } = useWikiPageTreeCollapse();
  const pagesById = new Map(collectPages(nodes));

  /**
   * A new parent needs a page that the user manages, the top level needs the
   * permission to create pages there. In a briefing and in a variant embed
   * the top level belongs to the locked root page alone.
   */
  const canDrop: TreeDropRules["canDrop"] = ({ parentId }, active) => {
    if (parentId === active.parentId) return true;
    if (parentId === null) return rootPageId === null && canCreateTopLevel;
    return pagesById.get(parentId)?.canAdmin === true;
  };

  const handleMove = async ({ activeId, target }: TreeMove) => {
    const formData = new FormData();
    formData.set("id", activeId);
    formData.set("referenceId", target.id);
    formData.set("position", WIKI_PAGE_DROP_POSITIONS[target.position]);
    await runAction(updateWikiPagePosition, formData, {
      // The successful reorder is visible in the sidebar itself
      successToast: false,
    });
  };

  return (
    <SortableTreeProvider
      id="wiki-page-tree"
      nodes={nodes}
      isExpanded={isExpanded}
      onExpand={expand}
      canDrop={canDrop}
      getName={(id) => pagesById.get(id)?.title ?? ""}
      onMove={handleMove}
    >
      {children}
    </SortableTreeProvider>
  );
};
