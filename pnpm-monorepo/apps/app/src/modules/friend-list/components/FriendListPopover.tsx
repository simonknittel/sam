"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import { usePathname } from "next/navigation";
import { useState, type ReactElement } from "react";
import { useFriendListQuery } from "../hooks/useFriendListQuery";
import { FRIEND_LIST_TITLE } from "../utils/friendListTexts";
import { FriendListIcon } from "./FriendListIcon";
import { LazyFriendListContent } from "./LazyFriendListContent";

interface Props {
  /**
   * The shell has a trigger in the top bar and one in the flyout of the mobile
   * action bar. Only the visible one reads the list and can be open.
   */
  readonly isTriggerVisible: boolean;
  readonly triggerClassName?: string;
  readonly triggerRender?: ReactElement;
  readonly side?: "top" | "bottom";
  readonly positionerClassName?: string;
}

/** The trigger with the badge, and the popover with the list */
export const FriendListPopover = ({
  isTriggerVisible,
  triggerClassName,
  triggerRender,
  side,
  positionerClassName,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const query = useFriendListQuery(isTriggerVisible);
  const activeCount = query.data
    ? [query.data.viewer, ...query.data.friends].filter(
        ({ isActive }) => isActive,
      ).length
    : 0;

  const changeOpen = (open: boolean) => {
    setIsOpen(open);
    // The list and the badge can be as old as the interval of the query
    if (open) void query.refetch();
  };

  if (!isTriggerVisible && isOpen) setIsOpen(false);

  /**
   * The links of the popover do not close it, and the shell stays on the page
   * after a navigation. Thus the popover closes when the path changes.
   */
  const pathname = usePathname();
  const [previousPathname, setPreviousPathname] = useState(pathname);
  if (pathname !== previousPathname) {
    setPreviousPathname(pathname);
    setIsOpen(false);
  }

  return (
    <PopoverBaseUI
      title={FRIEND_LIST_TITLE}
      trigger={<FriendListIcon activeCount={activeCount} />}
      triggerClassName={triggerClassName}
      triggerRender={triggerRender}
      triggerTitle={
        activeCount > 0
          ? `${FRIEND_LIST_TITLE}: ${activeCount} online`
          : FRIEND_LIST_TITLE
      }
      childrenClassName="max-h-(--available-height) w-96 max-w-[calc(100dvw-1rem)] overflow-y-auto overscroll-contain"
      side={side}
      positionerClassName={positionerClassName}
      open={isOpen}
      onOpenChange={changeOpen}
    >
      <LazyFriendListContent query={query} />
    </PopoverBaseUI>
  );
};
