import {
  SharingPopoverRuntimeTab,
  SharingPopoverTab,
  type SharingPopoverLocation,
} from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";

/**
 * The scheme of a link of a changelog entry that opens the sharing popover,
 * for example `sharing-popover:grants` or `sharing-popover:runtimes/browser`
 */
const SHARING_POPOVER_PROTOCOL = "sharing-popover:";

export const isSharingPopoverUrl = (url: string) =>
  url.startsWith(SHARING_POPOVER_PROTOCOL);

const isEnumValue = <Value extends string>(
  enumObject: Readonly<Record<string, Value>>,
  value: string | undefined,
): value is Value => Object.values<string>(enumObject).includes(value ?? "");

/** Null for an address that names no tab of the popover */
export const parseSharingPopoverUrl = (
  url: string,
): SharingPopoverLocation | null => {
  if (!URL.canParse(url)) return null;

  const { protocol, pathname, search, hash } = new URL(url);
  if (protocol !== SHARING_POPOVER_PROTOCOL || search || hash) return null;

  const [tab, runtimeTab, ...rest] = pathname.split("/");
  if (!isEnumValue(SharingPopoverTab, tab) || rest.length > 0) return null;

  switch (tab) {
    case SharingPopoverTab.Start:
    case SharingPopoverTab.Grants:
      return runtimeTab === undefined ? { tab } : null;

    case SharingPopoverTab.Runtimes:
      return isEnumValue(SharingPopoverRuntimeTab, runtimeTab)
        ? { tab, runtimeTab }
        : null;

    default:
      throw new Error(`Unknown tab: ${tab satisfies never}`);
  }
};
