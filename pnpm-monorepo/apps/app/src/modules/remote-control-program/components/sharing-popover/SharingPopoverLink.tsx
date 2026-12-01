"use client";

import type { ReactNode } from "react";
import { useSharingPopoverOpener } from "./SharingPopoverProvider";
import {
  SharingPopoverTab,
  type SharingPopoverLocation,
} from "./SharingPopoverTab";

interface Props {
  /** The start by default */
  readonly location?: SharingPopoverLocation;
  readonly children: ReactNode;
}

/**
 * Opens the sharing popover from a text, for example from the changelog.
 * Only the text for a user who cannot use the Remote Control Program.
 */
export const SharingPopoverLink = ({
  location = { tab: SharingPopoverTab.Start },
  children,
}: Props) => {
  const opener = useSharingPopoverOpener();

  if (!opener) return children;

  return (
    <button
      type="button"
      onClick={() => opener.open(location)}
      className="cursor-pointer text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
    >
      {children}
    </button>
  );
};
