/**
 * Each key gets a page picker in the wiki settings. Add a member here and its
 * texts in `WIKI_PAGE_LINK_TEXTS` to make another link configurable.
 */
export enum WikiPageLinkKey {
  Support = "support",
}

export const getWikiPageLinkSettingKey = (key: WikiPageLinkKey) =>
  `pageLink:${key}`;

/** The texts of the page picker of each page link in the wiki settings */
export const WIKI_PAGE_LINK_TEXTS: Readonly<
  Record<
    WikiPageLinkKey,
    { readonly label: string; readonly description: string }
  >
> = {
  [WikiPageLinkKey.Support]: {
    label: "Support-Seite",
    description:
      "Fragezeichen-Symbol in der Kopfleiste, Support-Button im mobilen Menü und Support-Links in Fehlermeldungen.",
  },
};

/**
 * The pages highlighted on the wiki landing page: four rows of its
 * three-column card grid
 */
export const MAXIMUM_WIKI_FEATURED_PAGES = 12;

/** An entry of the iframe allowlist */
export const WIKI_HOSTNAME_PATTERN =
  /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

/**
 * The most hostnames of the allowlist. The renders compare each iframe with
 * each hostname, and the settings page shows one entry for each hostname:
 * 100 is much more than the organization needs, and it keeps both small.
 */
export const MAXIMUM_WIKI_IFRAME_ALLOWLIST_ENTRIES = 100;
