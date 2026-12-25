import { SearchHitContent } from "@/modules/search/components/SearchHitContent";
import type {
  CitizenSearchHit,
  OrganizationSearchHit,
  SpynetSearchHit,
} from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";

interface Props {
  readonly hit: SpynetSearchHit;
}

export const SpynetSearchHitContent = ({ hit }: Props) => {
  const { profile } = hit;
  if (!profile) return <SearchHitContent hit={hit} />;

  switch (profile.type) {
    case SearchContentType.Citizen:
      return <CitizenHitContent profile={profile} />;

    case SearchContentType.Organization:
      return <OrganizationHitContent profile={profile} />;

    default:
      throw new Error(`Unknown profile type: ${profile satisfies never}`);
  }
};

interface CitizenHitContentProps {
  readonly profile: CitizenSearchHit;
}

const CitizenHitContent = ({ profile }: CitizenHitContentProps) => {
  return (
    <span className="flex w-full min-w-0 flex-col">
      {profile.handle ? (
        <span className="truncate" title={profile.handle}>
          {profile.handle}
        </span>
      ) : (
        <span className="text-neutral-500 italic">Unbekannt</span>
      )}

      <span className="text-sm text-neutral-500">
        {profile.community_moniker && (
          <HitDetail
            label="Community Moniker"
            value={profile.community_moniker}
          />
        )}
        {profile.spectrum_id && (
          <HitDetail label="Spectrum ID" value={profile.spectrum_id} />
        )}
        {profile.citizen_record && (
          <HitDetail label="Citizen ID" value={profile.citizen_record} />
        )}
        <HitDetail label="Internal ID" value={profile.id} />
      </span>
    </span>
  );
};

interface OrganizationHitContentProps {
  readonly profile: OrganizationSearchHit;
}

const OrganizationHitContent = ({ profile }: OrganizationHitContentProps) => {
  return (
    <span className="flex w-full min-w-0 flex-col">
      <span className="truncate" title={profile.name}>
        {profile.name}
      </span>

      <span className="text-sm text-neutral-500">
        <HitDetail label="Spectrum ID" value={profile.spectrum_id} />
        <HitDetail label="Internal ID" value={profile.id} />
      </span>
    </span>
  );
};

interface HitDetailProps {
  readonly label: string;
  readonly value: string;
}

const HitDetail = ({ label, value }: HitDetailProps) => {
  const text = `${label}: ${value}`;

  return (
    <span className="block truncate" title={text}>
      {text}
    </span>
  );
};
