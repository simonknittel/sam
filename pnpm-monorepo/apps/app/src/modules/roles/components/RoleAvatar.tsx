import { AvatarPlaceholder } from "@/modules/common/components/AvatarPlaceholder";
import {
  AVATAR_SIZE_CLASS_NAMES,
  type CitizenAvatarSize,
} from "@/modules/common/components/CitizenAvatarSize";
import {
  UploadedIcon,
  UploadedIconSize,
} from "@/modules/common/components/UploadedIcon";
import clsx from "clsx";
import { FaLock } from "react-icons/fa";

interface Props {
  /** The upload, null for a role without an icon */
  readonly icon: { readonly id: string; readonly mimeType: string } | null;
  readonly size: CitizenAvatarSize;
}

/** The icon of a role, next to its name */
export const RoleAvatar = ({ icon, size }: Props) => {
  if (!icon) return <AvatarPlaceholder icon={FaLock} size={size} />;

  return (
    <span
      className={clsx(
        "inline-flex shrink-0 items-center justify-center",
        AVATAR_SIZE_CLASS_NAMES[size],
      )}
    >
      <UploadedIcon upload={icon} size={UploadedIconSize.Medium} />
    </span>
  );
};
