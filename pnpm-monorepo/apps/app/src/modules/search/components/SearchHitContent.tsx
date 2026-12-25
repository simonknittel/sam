import { formatDate } from "@/modules/common/utils/formatDate";
import type { LinkedSearchHit } from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";
import { SEARCH_CONTENT_TYPE_DISPLAYS } from "../utils/searchContentTypes";
import { hasSearchMark } from "../utils/searchMarks";
import { SearchHitLayout } from "./SearchHitLayout";

const getDateText = ({ type, date }: LinkedSearchHit) => {
  const dateText = formatDate(date);

  return dateText && type === SearchContentType.Task
    ? `Bis ${dateText}`
    : dateText;
};

const getDetails = (hit: LinkedSearchHit): string[] => [
  // The organization ID is the context and also a keyword
  ...new Set(
    [
      hit.context,
      getDateText(hit),
      // Why the hit is here, when its title does not show it
      ...(hasSearchMark(hit.markedTitle) ? [] : hit.matchedKeywords),
    ].filter((text) => text !== null),
  ),
];

interface Props {
  readonly hit: LinkedSearchHit;
}

export const SearchHitContent = ({ hit }: Props) => {
  const { icon, label } = SEARCH_CONTENT_TYPE_DISPLAYS[hit.type];

  return (
    <SearchHitLayout
      icon={icon}
      title={hit.markedTitle}
      source={label}
      details={getDetails(hit)}
      preview={hit.preview}
      matchedTags={hit.matchedTags}
      isDimmed={!hit.isCurrent}
    />
  );
};
