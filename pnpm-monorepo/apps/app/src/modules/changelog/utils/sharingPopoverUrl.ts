import {
  BROWSER_RUNTIME_LOCATION,
  DESKTOP_COMPANION_LOCATION,
  SharingPopoverTab,
  type SharingPopoverLocation,
} from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";

/**
 * The scheme of a link of a changelog entry that opens the sharing popover,
 * for example `sharing-popover:runtimes/browser`
 */
const SHARING_POPOVER_SCHEME = "sharing-popover:";

/** By the text after the scheme */
const SHARING_POPOVER_LOCATIONS: ReadonlyMap<string, SharingPopoverLocation> =
  new Map<string, SharingPopoverLocation>([
    ["start", { tab: SharingPopoverTab.Start }],
    ["grants", { tab: SharingPopoverTab.Grants }],
    ["runtimes/browser", BROWSER_RUNTIME_LOCATION],
    ["runtimes/desktop_companion", DESKTOP_COMPANION_LOCATION],
    ["action_log", { tab: SharingPopoverTab.ActionLog }],
  ]);

export const isSharingPopoverUrl = (url: string) =>
  url.startsWith(SHARING_POPOVER_SCHEME);

/** Undefined for an address that names no tab of the popover */
export const findSharingPopoverLocation = (url: string) =>
  isSharingPopoverUrl(url)
    ? SHARING_POPOVER_LOCATIONS.get(url.slice(SHARING_POPOVER_SCHEME.length))
    : undefined;
