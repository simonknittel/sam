import { hasSearchMark } from "@/modules/search/utils/searchMarks";
import type {
  LinkedSearchHit,
  SpynetSearchProfile,
} from "@sam-monorepo/application";

/**
 * Tells why the hit is here when neither its title nor its profile shows it,
 * for example for an earlier handle. Null when one of them shows it.
 */
export const getMatchText = (
  { markedTitle, matchedKeywords }: LinkedSearchHit,
  profile: SpynetSearchProfile,
) => {
  const profileValues = new Set<string | null>(Object.values(profile));
  if (
    hasSearchMark(markedTitle) ||
    matchedKeywords.some((keyword) => profileValues.has(keyword))
  )
    return null;

  return matchedKeywords.length > 0
    ? `Gefunden über: ${matchedKeywords.join(", ")}`
    : null;
};
