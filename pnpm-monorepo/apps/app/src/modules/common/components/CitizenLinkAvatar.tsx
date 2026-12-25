"use client";

import { useCitizenAvatarUrl } from "@/modules/citizen/components/CitizenAvatarsProvider";
import {
  DiscordAvatarMotion,
  getDiscordAvatarSource,
} from "@/modules/discord/utils/getDiscordAvatarSource";
import clsx from "clsx";
import Image from "next/image";
import { useState } from "react";
import { FaUser } from "react-icons/fa";
import { AvatarPlaceholder } from "./AvatarPlaceholder";
import {
  AVATAR_SIZE_CLASS_NAMES,
  CitizenAvatarSize,
} from "./CitizenAvatarSize";

/**
 * The largest `CitizenAvatarSize` (`List`), the Discord image has twice this
 * size
 */
const LARGEST_CSS_SIZE = 32;

interface Props {
  readonly citizenId: string;
  readonly size: CitizenAvatarSize;
}

/**
 * An inline box in the line of the name, thus an ellipsis of the link or of its
 * parent still cuts a long name. The name is the accessible name of the link,
 * thus the image has no alt text.
 */
export const CitizenLinkAvatar = ({ citizenId, size }: Props) => {
  const avatarUrl = useCitizenAvatarUrl(citizenId);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string>();

  if (size === CitizenAvatarSize.None) return null;

  const source =
    avatarUrl && avatarUrl !== failedAvatarUrl
      ? getDiscordAvatarSource(
          avatarUrl,
          LARGEST_CSS_SIZE,
          DiscordAvatarMotion.Still,
        )
      : null;

  if (!source) return <AvatarPlaceholder icon={FaUser} size={size} />;

  return (
    <Image
      src={source}
      alt=""
      width={LARGEST_CSS_SIZE}
      height={LARGEST_CSS_SIZE}
      unoptimized
      loading="lazy"
      className={clsx(
        "inline-block shrink-0 rounded object-cover",
        AVATAR_SIZE_CLASS_NAMES[size],
      )}
      data-citizen-avatar=""
      onError={() => setFailedAvatarUrl(avatarUrl)}
    />
  );
};
