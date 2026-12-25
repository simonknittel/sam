import { getPublicUploadUrl } from "@/modules/common/utils/getPublicUploadUrl";
import clsx from "clsx";
import Image from "next/image";
import type { IconType } from "react-icons";
import { AvatarPlaceholder } from "./AvatarPlaceholder";
import {
  AVATAR_SIZE_CLASS_NAMES,
  type CitizenAvatarSize,
} from "./CitizenAvatarSize";

interface Props {
  /** Null shows the placeholder */
  readonly upload: { readonly id: string; readonly mimeType: string } | null;
  readonly placeholderIcon: IconType;
  readonly size: CitizenAvatarSize;
}

/** Next to the name of its owner, thus the icon has no alt text */
export const UploadedIconAvatar = ({
  upload,
  placeholderIcon,
  size,
}: Props) => {
  if (!upload) return <AvatarPlaceholder icon={placeholderIcon} size={size} />;

  return (
    <Image
      src={getPublicUploadUrl(upload.id)}
      alt=""
      width={32}
      height={32}
      className={clsx(
        "inline-block shrink-0 object-contain",
        AVATAR_SIZE_CLASS_NAMES[size],
      )}
      unoptimized={["image/svg+xml", "image/gif"].includes(upload.mimeType)}
      loading="lazy"
    />
  );
};
