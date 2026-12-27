import { Link } from "@/modules/common/components/Link";
import { getMatchText } from "@/modules/spynet/utils/getMatchText";
import type {
  LinkedSearchHit,
  SpynetSearchHit,
  SpynetSearchProfile,
} from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";
import { SearchHitContent } from "./SearchHitContent";

const getProfileDetails = (
  hit: LinkedSearchHit,
  profile: SpynetSearchProfile,
): string[] => {
  const details: readonly (readonly [label: string, value: string | null])[] =
    profile.type === SearchContentType.Citizen
      ? [
          ["Community Moniker", profile.community_moniker],
          ["Spectrum ID", profile.spectrum_id],
          ["Citizen ID", profile.citizen_record],
        ]
      : [["Spectrum ID", profile.spectrum_id]];

  const matchText = getMatchText(hit, profile);

  return [
    ...(matchText ? [matchText] : []),
    ...details.flatMap(([label, value]) =>
      value ? [`${label}: ${value}`] : [],
    ),
  ];
};

interface Props {
  readonly hit: LinkedSearchHit | SpynetSearchHit;
  readonly onOpen: (hit: LinkedSearchHit) => void;
}

export const SearchResultItem = ({ hit, onOpen }: Props) => {
  const profile = "profile" in hit ? hit.profile : null;

  return (
    <li>
      <Link
        href={hit.path}
        onClick={() => onOpen(hit)}
        // The middle click is not a click event
        onAuxClick={(event) => {
          if (event.button === 1) onOpen(hit);
        }}
        className="flex px-4 py-3 -outline-offset-2 outline-interaction-700 hover:bg-white/5 focus-visible:outline-2 active:bg-white/10"
      >
        <SearchHitContent
          hit={hit}
          details={profile ? getProfileDetails(hit, profile) : undefined}
          hasLongPreview
        />
      </Link>
    </li>
  );
};
