"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { FriendListPopover } from "@/modules/friend-list/components/FriendListPopover";
import { useIsLargeViewport } from "@/modules/onboarding/hooks/useIsLargeViewport";
import { useIsRemoteControlProgramAvailable } from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import { useMobileActionBarFlyout } from "./MobileActionBarFlyout";

/** The friend list, for a user of the Remote Control Program */
export const FriendList = () => {
  const isAvailable = useIsRemoteControlProgramAvailable();
  /** The mobile action bar, and thus the flyout, shows only on a small viewport */
  const isSmallViewport = !useIsLargeViewport();
  const flyout = useMobileActionBarFlyout();
  if (!isAvailable) return null;

  return (
    <FriendListPopover
      isTriggerVisible={isSmallViewport && flyout.isVisible}
      triggerRender={<Button2 variant={Button2Variant.Secondary} />}
      side="bottom"
      positionerClassName="z-60"
    />
  );
};
