"use client";

import { FriendListPopover } from "@/modules/friend-list/components/FriendListPopover";
import { useIsLargeViewport } from "@/modules/onboarding/hooks/useIsLargeViewport";
import { useIsRemoteControlProgramAvailable } from "@/modules/remote-control-program/runtime/useBrowserRuntime";

/** The friend list, for a user of the Remote Control Program */
export const FriendList = () => {
  const isAvailable = useIsRemoteControlProgramAvailable();
  /** The top bar shows only on a large viewport */
  const isLargeViewport = useIsLargeViewport();
  if (!isAvailable) return null;

  return (
    <FriendListPopover
      isTriggerVisible={isLargeViewport}
      triggerClassName="h-full px-4 flex items-center text-neutral-500 hover:bg-tertiary hover:text-white focus-visible:bg-tertiary focus-visible:text-white active:text-neutral-300 cursor-pointer"
    />
  );
};
