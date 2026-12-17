import { readBrowserSettingsAttribute } from "@/modules/common/utils/browserSettings";
import { init } from "@plausible-analytics/tracker";

/**
 * Reads the attribute directly instead of through `getBrowserSettings()`:
 * this file runs on every page, and the `env` module would put Zod into the
 * bundle of the public pages too.
 */
const settings = readBrowserSettingsAttribute();

if (settings?.plausibleEndpoint) {
  init({
    domain: new URL(settings.appBaseUrl).host,
    endpoint: settings.plausibleEndpoint,
    outboundLinks: true,
  });
}
