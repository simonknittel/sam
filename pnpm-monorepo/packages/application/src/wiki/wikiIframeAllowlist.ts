import { SettingKey } from "@sam-monorepo/domain";
import {
  collectWikiIframeSrcs,
  isWikiIframeSrcAllowed,
} from "@sam-monorepo/wiki-editor";
import type { ApplicationContext } from "../context.js";
import { readSettingValue } from "../settings/readSettings.js";

/**
 * Content that does not come from the editor (an import, a Markdown text)
 * bypasses the insertion-time validation, thus its writes check it with this
 * function
 */
export const findDisallowedWikiIframeSources = async (
  prisma: ApplicationContext["prisma"],
  content: unknown,
): Promise<string[]> => {
  const iframeAllowlist = await readSettingValue(
    prisma,
    SettingKey.WikiIframeAllowlist,
  );

  return collectWikiIframeSrcs(content).filter(
    (source) => !isWikiIframeSrcAllowed(source, iframeAllowlist),
  );
};
