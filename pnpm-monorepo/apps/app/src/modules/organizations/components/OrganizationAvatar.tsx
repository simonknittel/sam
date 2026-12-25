import { AvatarPlaceholder } from "@/modules/common/components/AvatarPlaceholder";
import {
  AVATAR_SIZE_CLASS_NAMES,
  type CitizenAvatarSize,
} from "@/modules/common/components/CitizenAvatarSize";
import clsx from "clsx";
import Image from "next/image";
import { FaSitemap } from "react-icons/fa";

interface Props {
  readonly logoUrl: string | null;
  readonly size: CitizenAvatarSize;
}

/** Next to the name of the organization, thus the logo has no alt text */
export const OrganizationAvatar = ({ logoUrl, size }: Props) => {
  if (!logoUrl) return <AvatarPlaceholder icon={FaSitemap} size={size} />;

  return (
    <Image
      src={logoUrl}
      alt=""
      width={32}
      height={32}
      className={clsx(
        "inline-block shrink-0 rounded bg-black object-contain",
        AVATAR_SIZE_CLASS_NAMES[size],
      )}
    />
  );
};
