"use client";

import { DragHandle } from "@/modules/common/components/DragHandle";
import { Link } from "@/modules/common/components/Link";
import {
  TreeDropIndicator,
  useSortableTreeItem,
  useSortableTreeStatus,
} from "@/modules/common/components/SortableTree";
import { TreeDropPosition } from "@/modules/common/utils/sortableTree";
import type { WikiTreeNode } from "@sam-monorepo/wiki-editor/helpers";
import clsx from "clsx";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { FaChevronDown, FaChevronRight, FaPlus } from "react-icons/fa";
import { buildWikiPageHref, getActiveWikiPageId } from "../utils/wikiPageHref";
import { useCreateWikiPage } from "./CreateWikiPageProvider";
import { useWikiPageHrefMode } from "./WikiPageHrefModeProvider";
import { WikiPageIcon } from "./WikiPageIcon";
import { useWikiPageTreeCollapse } from "./WikiPageTreeCollapseProvider";
import { WikiPageTreeDragAndDrop } from "./WikiPageTreeDragAndDrop";

interface Props {
  readonly className?: string;
  readonly nodes: WikiTreeNode[];
  readonly dimmedPageIds?: readonly string[];
}

export const WikiPageTree = ({ className, nodes, dimmedPageIds }: Props) => {
  return (
    <WikiPageTreeDragAndDrop nodes={nodes}>
      <RootList
        className={className}
        nodes={nodes}
        dimmedPageIds={dimmedPageIds}
      />
    </WikiPageTreeDragAndDrop>
  );
};

/**
 * The sidebar scrolls the tree from `md` up. Below `md` the tree is in a
 * flyout that the page scrolls, thus there is no container and the tree does
 * not move the page.
 */
const findScrollContainer = (element: HTMLElement) => {
  for (
    let ancestor = element.parentElement;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    const { overflowY } = getComputedStyle(ancestor);
    if (overflowY === "auto" || overflowY === "scroll") return ancestor;
  }

  return null;
};

/**
 * Centers the row, so that its ancestors and its expanded subpages are also
 * visible. A row that is fully visible stays where it is, thus a click in the
 * tree does not move the tree. Not `scrollIntoView()`: it also scrolls the
 * page, and its `container` option is only in Chromium.
 */
const revealInScrollContainer = (container: HTMLElement, row: HTMLElement) => {
  const containerRect = container.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  if (
    rowRect.top >= containerRect.top &&
    rowRect.bottom <= containerRect.bottom
  )
    return;

  container.scrollTop +=
    rowRect.top -
    containerRect.top -
    (container.clientHeight - rowRect.height) / 2;
};

const RootList = ({ className, nodes, dimmedPageIds }: Props) => {
  const { isPending, isDragging } = useSortableTreeStatus();
  const dimmedIds = new Set(dimmedPageIds ?? []);
  const pathname = usePathname();
  const hrefMode = useWikiPageHrefMode();
  const activePageId = getActiveWikiPageId(hrefMode, pathname);
  const listRef = useRef<HTMLUListElement>(null);

  /**
   * Only the opened page moves the tree. If a row came into view each time
   * it mounts, "Alle ausklappen" would move the tree to the opened page.
   */
  useEffect(() => {
    const activeLink = listRef.current?.querySelector<HTMLElement>(
      '[aria-current="page"]',
    );
    if (!activeLink) return;

    const container = findScrollContainer(activeLink);
    if (container) revealInScrollContainer(container, activeLink);
  }, [activePageId]);

  return (
    <ul
      ref={listRef}
      className={clsx(
        "flex flex-col gap-4",
        {
          "pointer-events-none animate-pulse cursor-wait": isPending,
          // The links and buttons of the rows keep their own cursor otherwise
          "cursor-grabbing *:cursor-grabbing [&_*]:cursor-grabbing": isDragging,
        },
        className,
      )}
    >
      {nodes.map((node) => (
        <TreeItem key={node.id} node={node} isRoot dimmedIds={dimmedIds} />
      ))}
    </ul>
  );
};

interface ExpandButtonProps {
  readonly pageId: string;
  readonly subtreeId: string;
  readonly isExpanded: boolean;
}

const ExpandButton = ({ pageId, subtreeId, isExpanded }: ExpandButtonProps) => {
  const { toggle } = useWikiPageTreeCollapse();

  return (
    <button
      type="button"
      onClick={() => toggle(pageId)}
      aria-expanded={isExpanded}
      aria-controls={isExpanded ? subtreeId : undefined}
      title={isExpanded ? "Unterseiten ausblenden" : "Unterseiten anzeigen"}
      className="flex-none cursor-pointer p-1 text-neutral-500 hover:text-interaction-500 focus-visible:text-interaction-500 active:text-interaction-300"
    >
      {isExpanded ? (
        <FaChevronDown className="size-3" />
      ) : (
        <FaChevronRight className="size-3" />
      )}
    </button>
  );
};

interface CreateSubpageButtonProps {
  readonly pageId: string;
  /**
   * Shown disabled to those who may edit the page but not manage it, so that
   * it explains itself
   */
  readonly canCreate: boolean;
}

const CreateSubpageButton = ({
  pageId,
  canCreate,
}: CreateSubpageButtonProps) => {
  const { openCreateWikiPageModal } = useCreateWikiPage();

  return (
    <button
      type="button"
      onClick={() => openCreateWikiPageModal(pageId)}
      disabled={!canCreate}
      title={
        canCreate
          ? "Neue Unterseite erstellen"
          : "Unterseiten können nur Verwalter dieser Seite erstellen"
      }
      className={clsx("p-1", {
        "cursor-pointer text-neutral-500 hover:text-interaction-500 focus-visible:text-interaction-500":
          canCreate,
        "cursor-not-allowed text-neutral-700": !canCreate,
      })}
    >
      <FaPlus className="size-3" />
    </button>
  );
};

interface TreeItemProps {
  readonly node: WikiTreeNode;
  readonly isRoot?: boolean;
  readonly dimmedIds: ReadonlySet<string>;
}

const TreeItem = ({ node, isRoot = false, dimmedIds }: TreeItemProps) => {
  const pathname = usePathname();
  const hrefMode = useWikiPageHrefMode();
  const { rowRef, handleProps, isDragging, dropPosition } = useSortableTreeItem(
    node.id,
  );
  const { isExpanded } = useWikiPageTreeCollapse();
  const isActive = getActiveWikiPageId(hrefMode, pathname) === node.id;
  /**
   * The root page of a briefing or a variant embed can neither be moved nor
   * get siblings
   */
  const isLockedRoot = node.id === hrefMode.rootPageId;

  const hasChildren = node.children.length > 0;
  const showsChildren = hasChildren && isExpanded(node.id);
  const subtreeId = `wiki-subtree-${node.id}`;

  return (
    <li
      // Margin instead of padding so the active background keeps a gap
      // matching the nesting level
      className={clsx("relative", {
        "ml-5": !isRoot,
        "opacity-25": isDragging,
      })}
    >
      <span ref={rowRef} className="relative flex items-center gap-1">
        {(dropPosition === TreeDropPosition.Before ||
          dropPosition === TreeDropPosition.Inside) && (
          <TreeDropIndicator position={dropPosition} />
        )}

        <span
          className={clsx(
            "group flex min-w-0 flex-1 items-center gap-1 rounded-secondary pl-1",
            {
              "bg-neutral-800": isActive,
              // Row-level (not subtree-level) so nested dimmed pages don't compound
              "opacity-50": dimmedIds.has(node.id),
            },
          )}
        >
          {hasChildren ? (
            <ExpandButton
              pageId={node.id}
              subtreeId={subtreeId}
              isExpanded={showsChildren}
            />
          ) : (
            // Keeps titles aligned with those of their collapsible siblings
            <span aria-hidden className="size-5 flex-none" />
          )}

          {node.iconId && <WikiPageIcon iconId={node.iconId} />}

          <Link
            href={buildWikiPageHref(hrefMode, node)}
            // The tree can show a link for every page of the wiki, and each
            // prefetch is a full server render of the target page — too much
            // for links the viewer mostly never opens
            prefetch={false}
            aria-current={isActive ? "page" : undefined}
            className={clsx(
              "block flex-1 truncate py-1 pr-2 hover:text-interaction-500",
              {
                "text-neutral-50": isActive,
                "text-neutral-300": !isActive,
                "font-bold": isRoot,
              },
            )}
            title={node.title}
          >
            {node.title}
          </Link>

          {(node.canAdmin || node.canEdit) && (
            // Collapsed to zero width instead of merely hidden, so the title
            // gets the whole row while the buttons are away and only gives
            // that space back once they appear. The dragged row keeps them.
            <span
              className={clsx("flex flex-none items-center overflow-hidden", {
                "w-auto": isDragging,
                "w-0 group-hover:w-auto focus-within:w-auto": !isDragging,
              })}
            >
              {node.canAdmin && !isLockedRoot && (
                <DragHandle
                  label={`"${node.title}" verschieben`}
                  className="p-1"
                  iconClassName="size-3"
                  {...handleProps}
                />
              )}
              {node.canEdit && (
                <CreateSubpageButton
                  pageId={node.id}
                  canCreate={node.canAdmin}
                />
              )}
            </span>
          )}
        </span>
      </span>

      {showsChildren && (
        <ul id={subtreeId} className="flex flex-col">
          {node.children.map((child) => (
            <TreeItem key={child.id} node={child} dimmedIds={dimmedIds} />
          ))}
        </ul>
      )}

      {dropPosition === TreeDropPosition.After && (
        <TreeDropIndicator position={dropPosition} />
      )}
    </li>
  );
};
