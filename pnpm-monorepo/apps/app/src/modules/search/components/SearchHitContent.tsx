import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { formatDate } from "@/modules/common/utils/formatDate";
import { WikiPageIcon } from "@/modules/wiki/components/WikiPageIcon";
import type { LinkedSearchHit } from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";
import { getSearchHitAvatar } from "../utils/getSearchHitAvatar";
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
  /** Instead of the usual details of the hit */
  readonly details?: readonly string[];
  /** See `SearchHitLayout` */
  readonly hasLongPreview?: boolean;
}

export const SearchHitContent = ({ hit, details, hasLongPreview }: Props) => {
  const { icon: typeIcon, label } = SEARCH_CONTENT_TYPE_DISPLAYS[hit.type];
  const avatar = getSearchHitAvatar(hit, CitizenAvatarSize.Text);
  const icon = hit.icon ? <WikiPageIcon iconId={hit.icon.id} /> : typeIcon;

  return (
    <SearchHitLayout
      icon={avatar ? null : icon}
      avatar={avatar}
      title={hit.markedTitle}
      source={label}
      details={details ?? getDetails(hit)}
      preview={hit.preview}
      hasLongPreview={hasLongPreview}
      matchedTags={hit.matchedTags}
      status={hit.status}
    />
  );
};
