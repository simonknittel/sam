import type { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLinkAvatar } from "@/modules/common/components/CitizenLinkAvatar";
import { UploadedIconAvatar } from "@/modules/common/components/UploadedIconAvatar";
import { OrganizationAvatar } from "@/modules/organizations/components/OrganizationAvatar";
import type { LinkedSearchHit } from "@sam-monorepo/application";
import { SearchContentType } from "@sam-monorepo/domain";
import { FaLock } from "react-icons/fa";
import { MdWorkspaces } from "react-icons/md";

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
      return (
        <UploadedIconAvatar
          upload={icon}
          placeholderIcon={FaLock}
          size={size}
        />
      );

    case SearchContentType.ShipVariant:
      return (
        <UploadedIconAvatar
          upload={icon}
          placeholderIcon={MdWorkspaces}
          size={size}
        />
      );

    default:
      return null;
  }
};
