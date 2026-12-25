import clsx from "clsx";
import type { IconType } from "react-icons";
import {
  AVATAR_SIZE_CLASS_NAMES,
  type CitizenAvatarSize,
} from "./CitizenAvatarSize";

interface Props {
  readonly icon: IconType;
  readonly size: CitizenAvatarSize;
}

/** For a citizen, an organization or a role without a picture */
export const AvatarPlaceholder = ({ icon: Icon, size }: Props) => {
  return (
    <span
      className={clsx(
        "relative inline-block shrink-0 rounded bg-neutral-700 text-neutral-400",
        AVATAR_SIZE_CLASS_NAMES[size],
      )}
      aria-hidden
    >
      {/* Out of the flow, thus the box has the baseline of an image */}
      <Icon className="absolute inset-0 m-auto size-[55%]" />
    </span>
  );
};
