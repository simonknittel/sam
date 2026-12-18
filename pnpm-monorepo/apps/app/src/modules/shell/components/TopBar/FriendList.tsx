"use client";

import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import { FriendListIcon } from "@/modules/friend-list/components/FriendListIcon";
import { LazyFriendListContent } from "@/modules/friend-list/components/LazyFriendListContent";
import { useFriendListQuery } from "@/modules/friend-list/hooks/useFriendListQuery";
import { FRIEND_LIST_TITLE } from "@/modules/friend-list/utils/friendListTexts";
import { useIsLargeViewport } from "@/modules/onboarding/hooks/useIsLargeViewport";
import { useIsRemoteControlProgramAvailable } from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import { usePathname } from "next/navigation";
import { useState } from "react";

/** The citizens who share their live data, for a user of the Remote Control Program */
export const FriendList = () => {
  const isAvailable = useIsRemoteControlProgramAvailable();
  if (!isAvailable) return null;

  return <FriendListPopover />;
};

const FriendListPopover = () => {
  const [isOpen, setIsOpen] = useState(false);
  /** The top bar shows only on a large viewport */
  const query = useFriendListQuery(useIsLargeViewport());
  const activeCount =
    query.data?.friends.filter(({ isActive }) => isActive).length ?? 0;

  const changeOpen = (open: boolean) => {
    setIsOpen(open);
    // The list and the badge can be as old as the interval of the query
    if (open) void query.refetch();
  };

  /**
   * The links of the popover do not close it, and the top bar stays on the
   * page after a navigation. Thus the popover closes when the path changes.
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
      triggerClassName="h-full px-4 flex items-center text-neutral-500 hover:bg-tertiary hover:text-white focus-visible:bg-tertiary focus-visible:text-white active:text-neutral-300 cursor-pointer"
      triggerTitle={
        activeCount > 0
          ? `${FRIEND_LIST_TITLE}: ${activeCount} online`
          : FRIEND_LIST_TITLE
      }
      childrenClassName="max-h-(--available-height) w-96 overflow-y-auto overscroll-contain"
      open={isOpen}
      onOpenChange={changeOpen}
    >
      <LazyFriendListContent query={query} />
    </PopoverBaseUI>
  );
};
