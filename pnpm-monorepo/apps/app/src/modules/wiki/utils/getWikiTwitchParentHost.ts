import { getBrowserSettings } from "@/modules/common/utils/getBrowserSettings";

/**
 * Twitch's player requires the embedding site's hostname (without port) as
 * its `parent` query parameter. Derived from the runtime host so stored
 * documents stay host-independent.
 */
export const getWikiTwitchParentHost = () =>
  new URL(getBrowserSettings().appBaseUrl).hostname;
