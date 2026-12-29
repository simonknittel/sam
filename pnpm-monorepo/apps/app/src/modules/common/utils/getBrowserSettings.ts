import { env } from "@/env";
import { resolvePublicUploadBaseUrl } from "@sam-monorepo/domain";
import {
  BROWSER_SETTINGS_ATTRIBUTE,
  readBrowserSettingsAttribute,
  type BrowserSettings,
} from "./browserSettings";

const createBrowserSettings = (): BrowserSettings => ({
  appBaseUrl: env.APP_BASE_URL,
  publicUploadBaseUrl: resolvePublicUploadBaseUrl(env.S3_PUBLIC_URL),
  plausibleEndpoint: env.PLAUSIBLE_ENDPOINT,
});

/**
 * For code that runs on the server and in the browser. An attribute instead
 * of a React context on purpose: upload URLs are also built by plain
 * utilities and by components which render in both server and client trees,
 * where hooks are not an option.
 */
export const getBrowserSettings = (): BrowserSettings => {
  if (typeof window === "undefined") return createBrowserSettings();

  const settings = readBrowserSettingsAttribute();
  if (!settings)
    throw new Error(
      `Missing ${BROWSER_SETTINGS_ATTRIBUTE} on <html> — it must be rendered by the root layout`,
    );
  return settings;
};
