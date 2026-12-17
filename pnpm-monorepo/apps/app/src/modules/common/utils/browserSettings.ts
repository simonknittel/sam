/**
 * The settings of the server for browser code that gets no props from a
 * server component. Each visitor can read them, also without a login.
 */
export interface BrowserSettings {
  readonly appBaseUrl: string;
  readonly publicUploadBaseUrl: string;
  readonly plausibleEndpoint: string | undefined;
}

/** The root layout renders it on <html> */
export const BROWSER_SETTINGS_ATTRIBUTE = "data-browser-settings";

/**
 * Only for the browser. Null on a page without the root layout, for example
 * the error page of Next.js.
 */
export const readBrowserSettingsAttribute = () => {
  const value = window.document.documentElement.getAttribute(
    BROWSER_SETTINGS_ATTRIBUTE,
  );
  return value ? (JSON.parse(value) as BrowserSettings) : null;
};
