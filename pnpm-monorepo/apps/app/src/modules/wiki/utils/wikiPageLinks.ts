import { WikiPageLinkKey } from "@sam-monorepo/domain";

/**
 * This module must stay importable from client components (pure data, no
 * server-only imports).
 */
const WIKI_PAGE_LINK_KEYS: ReadonlySet<string> = new Set(
  Object.values(WikiPageLinkKey),
);

export const isWikiPageLinkKey = (key: string): key is WikiPageLinkKey =>
  WIKI_PAGE_LINK_KEYS.has(key);

/**
 * Stable URL redirecting to the configured page (or `/app/wiki` when
 * unset) — for places that cannot resolve the setting server-side, like
 * client components. Server components should prefer
 * `getWikiPageLinkTarget` to link the page directly.
 */
export const wikiPageLinkHref = (key: WikiPageLinkKey) =>
  `/app/wiki/link/${key}`;
