import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { SearchHitContent } from "@/modules/search/components/SearchHitContent";
import { getSearchHitAvatar } from "@/modules/search/utils/getSearchHitAvatar";
import type {
  CitizenSearchHit,
  OrganizationSearchHit,
  SpynetSearchHit,
  SpynetSearchProfile,
} from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";
import { getMatchText } from "../utils/getMatchText";

interface Props {
  readonly hit: SpynetSearchHit;
}

export const SpynetSearchHitContent = ({ hit }: Props) => {
  const { profile } = hit;
  if (!profile) return <SearchHitContent hit={hit} />;

  return (
    <span className="flex w-full min-w-0 items-start">
      {getSearchHitAvatar(hit, CitizenAvatarSize.List)}
      <ProfileText profile={profile} matchText={getMatchText(hit, profile)} />
    </span>
  );
};

interface ProfileTextProps {
  readonly profile: SpynetSearchProfile;
  readonly matchText: string | null;
}

const ProfileText = ({ profile, matchText }: ProfileTextProps) => {
  switch (profile.type) {
    case SearchContentType.Citizen:
      return <CitizenText profile={profile} matchText={matchText} />;

    case SearchContentType.Organization:
      return <OrganizationText profile={profile} />;

    default:
      throw new Error(`Unknown profile type: ${profile satisfies never}`);
  }
};

interface CitizenTextProps {
  readonly profile: CitizenSearchHit;
  readonly matchText: string | null;
}

const CitizenText = ({ profile, matchText }: CitizenTextProps) => {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      {profile.handle ? (
        <span className="truncate" title={profile.handle}>
          {profile.handle}
        </span>
      ) : (
        <span className="text-neutral-500 italic">Unbekannt</span>
      )}

      <span className="text-sm text-neutral-500">
        {matchText && <HitDetail text={matchText} />}
        {profile.community_moniker && (
          <HitDetail text={`Community Moniker: ${profile.community_moniker}`} />
        )}
        {profile.spectrum_id && (
          <HitDetail text={`Spectrum ID: ${profile.spectrum_id}`} />
        )}
        {profile.citizen_record && (
          <HitDetail text={`Citizen ID: ${profile.citizen_record}`} />
        )}
        <HitDetail text={`Internal ID: ${profile.id}`} />
      </span>
    </span>
  );
};

interface OrganizationTextProps {
  readonly profile: OrganizationSearchHit;
}

const OrganizationText = ({ profile }: OrganizationTextProps) => {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate" title={profile.name}>
        {profile.name}
      </span>

      <span className="text-sm text-neutral-500">
        <HitDetail text={`Spectrum ID: ${profile.spectrum_id}`} />
        <HitDetail text={`Internal ID: ${profile.id}`} />
      </span>
    </span>
  );
};

interface HitDetailProps {
  readonly text: string;
}

const HitDetail = ({ text }: HitDetailProps) => {
  return (
    <span className="block truncate" title={text}>
      {text}
    </span>
  );
};
