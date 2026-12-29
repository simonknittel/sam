import {
  BROWSER_RUNTIME_LOCATION,
  DESKTOP_COMPANION_LOCATION,
  SharingPopoverTab,
  type SharingPopoverLocation,
} from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import {
  isSharingPopoverUrl,
  SHARING_POPOVER_SCHEME,
} from "@sam-monorepo/changelog";

/** By the text after the scheme */
const SHARING_POPOVER_LOCATIONS: ReadonlyMap<string, SharingPopoverLocation> =
  new Map<string, SharingPopoverLocation>([
    ["start", { tab: SharingPopoverTab.Start }],
    ["grants", { tab: SharingPopoverTab.Grants }],
    ["runtimes/browser", BROWSER_RUNTIME_LOCATION],
    ["runtimes/desktop_companion", DESKTOP_COMPANION_LOCATION],
    ["action_log", { tab: SharingPopoverTab.ActionLog }],
  ]);

/** Undefined for an address that names no tab of the popover */
export const findSharingPopoverLocation = (url: string) =>
  isSharingPopoverUrl(url)
    ? SHARING_POPOVER_LOCATIONS.get(url.slice(SHARING_POPOVER_SCHEME.length))
    : undefined;
