import type { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLinkAvatar } from "@/modules/common/components/CitizenLinkAvatar";
import { OrganizationAvatar } from "@/modules/organizations/components/OrganizationAvatar";
import { RoleAvatar } from "@/modules/roles/components/RoleAvatar";
import type { LinkedSearchHit } from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";

/** Null for the types that have no avatar */
export const getSearchHitAvatar = (
  { type, id, logoUrl, icon }: LinkedSearchHit,
  size: CitizenAvatarSize,
) => {
  switch (type) {
    case SearchContentType.Citizen:
      return <CitizenLinkAvatar citizenId={id} size={size} />;

    case SearchContentType.Organization:
      return <OrganizationAvatar logoUrl={logoUrl} size={size} />;

    case SearchContentType.Role:
      return <RoleAvatar icon={icon} size={size} />;

    default:
      return null;
  }
};
