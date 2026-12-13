import { requireAuthenticationPage } from "@/modules/auth/server";
import { WikiScopeKind } from "@sam-monorepo/domain";
import type { WikiPageHrefMode } from "../utils/wikiPageHref";

/**
 * A page at the top level needs `wiki;create` (the server checks it again).
 * A variant embed has no top level.
 */
export const canCreateTopLevelWikiPage = async (hrefMode: WikiPageHrefMode) => {
  if (hrefMode.scope === WikiScopeKind.Variant) return false;

  const authentication = await requireAuthenticationPage();
  return authentication.authorize("wiki", "create");
};
