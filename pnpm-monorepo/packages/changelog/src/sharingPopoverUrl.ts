/**
 * The scheme of a link of a changelog entry that opens the sharing popover of
 * the app, for example `sharing-popover:runtimes/browser`
 */
export const SHARING_POPOVER_SCHEME = "sharing-popover:";

export const isSharingPopoverUrl = (url: string) =>
  url.startsWith(SHARING_POPOVER_SCHEME);
