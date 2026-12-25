"use client";

import { FilterChip } from "@/modules/common/components/FilterChip";
import {
  UploadedIcon,
  UploadedIconSize,
} from "@/modules/common/components/UploadedIcon";
import type { BadgeRoleTag } from "@/modules/roles/queries/getRoles";

interface Props {
  readonly tag: BadgeRoleTag;
  readonly isPressed: boolean;
  readonly onClick: (tag: BadgeRoleTag) => void;
}

export const RoleTagChip = ({ tag, isPressed, onClick }: Props) => {
  return (
    <FilterChip
      isPressed={isPressed}
      title={tag.description ?? undefined}
      onClick={() => onClick(tag)}
    >
      {tag.icon && (
        <span className="flex size-4 flex-none items-center justify-center">
          <UploadedIcon upload={tag.icon} size={UploadedIconSize.Small} />
        </span>
      )}

      {tag.name}
    </FilterChip>
  );
};
