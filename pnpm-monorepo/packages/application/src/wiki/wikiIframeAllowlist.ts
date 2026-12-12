import { SettingKey } from "@sam-monorepo/domain";
import {
  collectWikiIframeSrcs,
  isWikiIframeSrcAllowed,
} from "@sam-monorepo/wiki-editor";
import type { ApplicationContext } from "../context.js";
import { readSettingValue } from "../settings/readSettings.js";

/** The hostnames that generic iframes may embed. An invalid value allows none. */
export const loadWikiIframeAllowlist = (
  prisma: ApplicationContext["prisma"],
): Promise<string[]> =>
  readSettingValue({ prisma }, SettingKey.WikiIframeAllowlist);

/**
 * Content that does not come from the editor (an import, a Markdown text)
 * bypasses the insertion-time validation, thus its writes check it with this
 * function
 */
export const findDisallowedWikiIframeSources = async (
  prisma: ApplicationContext["prisma"],
  content: unknown,
): Promise<string[]> => {
  const iframeAllowlist = await loadWikiIframeAllowlist(prisma);

  return collectWikiIframeSrcs(content).filter(
    (source) => !isWikiIframeSrcAllowed(source, iframeAllowlist),
  );
};
