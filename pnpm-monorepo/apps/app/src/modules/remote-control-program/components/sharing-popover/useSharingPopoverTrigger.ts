"use client";

import { api } from "@/trpc/react";
import { RuntimeKind } from "@sam-monorepo/domain";
import { ChannelStatus } from "@sam-monorepo/remote-control-program-runtime";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  useBrowserRuntime,
  useIsRemoteControlProgramAvailable,
} from "../../runtime/useBrowserRuntime";
import { useSharingPopoverOpenState } from "./SharingPopoverProvider";

/** The accessible name of the popover and of its triggers */
export const SHARING_POPOVER_TITLE = "Remote Control Program";

/**
 * The trigger is on each page. The presence of a desktop companion changes
 * seldom, and a hidden tab reads nothing.
 */
const OWN_RUNTIMES_READ_INTERVAL_MILLISECONDS = 30_000;

/**
 * A runtime of the owner is connected to the relay: the browser runtime of
 * this browser, or a desktop companion with a valid lease of the presence.
 * The other browsers of the owner do not count.
 */
const useIsRuntimeConnected = (
  runtime: ReturnType<typeof useBrowserRuntime>,
) => {
  const isBrowserRuntimeConnected =
    runtime?.state.channel.status === ChannelStatus.Connected;

  const { data } = api.remoteControlProgram.listOwnRuntimes.useQuery(
    undefined,
    {
      // The connection of this browser already gives the answer
      enabled:
        useIsRemoteControlProgramAvailable() && !isBrowserRuntimeConnected,
      refetchInterval: OWN_RUNTIMES_READ_INTERVAL_MILLISECONDS,
      retry: false,
    },
  );

  return (
    isBrowserRuntimeConnected ||
    (data?.runtimes.some(
      (ownRuntime) =>
        ownRuntime.kind === RuntimeKind.desktop_companion &&
        ownRuntime.isOnline,
    ) ??
      false)
  );
};

/**
 * The open state of the sharing popover and the state of its trigger, for
 * the item of the top bar and the button in the flyout of the mobile action
 * bar
 *
 * @param canActOnRequest The surface is visible: it opens when a control UI
 * opens the popover (see `useSharingPopoverOpenState()`)
 */
export const useSharingPopoverTrigger = (canActOnRequest: boolean) => {
  const runtime = useBrowserRuntime();
  const { isOpen, locationOfControlUi, setIsOpen, changeOpenByUser } =
    useSharingPopoverOpenState(canActOnRequest);

  /**
   * The links of the popover (for example a citizen of a grant) do not close
   * it, and the shell stays on the page after a navigation. Thus the popover
   * closes when the path changes.
   */
  const pathname = usePathname();
  const [previousPathname, setPreviousPathname] = useState(pathname);
  if (pathname !== previousPathname) {
    setPreviousPathname(pathname);
    setIsOpen(false);
  }

  /** The owner does not see the runtime, thus the trigger shows the note */
  const isWaitingForFolderPermission =
    runtime?.state.isWaitingForFolderPermission ?? false;
  const isRuntimeConnected = useIsRuntimeConnected(runtime);

  return {
    isOpen,
    locationOfControlUi,
    onOpenChange: changeOpenByUser,
    isWaitingForFolderPermission,
    isRuntimeConnected,
    triggerLabel: getTriggerLabel(
      isWaitingForFolderPermission,
      isRuntimeConnected,
    ),
  };
};

/** The note of the folder has priority over the connection */
const getTriggerLabel = (
  isWaitingForFolderPermission: boolean,
  isRuntimeConnected: boolean,
) => {
  if (isWaitingForFolderPermission)
    return `${SHARING_POPOVER_TITLE}: Ordnerzugriff nötig`;
  if (isRuntimeConnected) return `${SHARING_POPOVER_TITLE}: Runtime verbunden`;
  return SHARING_POPOVER_TITLE;
};
