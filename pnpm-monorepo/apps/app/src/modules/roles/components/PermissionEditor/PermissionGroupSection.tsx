import {
  PermissionGroupLayout,
  type PermissionEditorGroup,
} from "@sam-monorepo/domain";
import { useId } from "react";
import { PermissionFrame } from "./PermissionFrame";
import { PermissionGridItem } from "./PermissionGridItem";
import { PermissionListItem } from "./PermissionListItem";

interface Props {
  readonly group: PermissionEditorGroup;
}

export const PermissionGroupSection = ({ group }: Props) => {
  const headingId = useId();

  if (!group.title) return <PermissionGroupItems group={group} />;

  return (
    <PermissionFrame title={group.title} headingId={headingId}>
      <PermissionGroupItems group={group} headingId={headingId} />
    </PermissionFrame>
  );
};

interface PermissionGroupItemsProps {
  readonly group: PermissionEditorGroup;
  readonly headingId?: string;
}

const PermissionGroupItems = ({
  group,
  headingId,
}: PermissionGroupItemsProps) => {
  switch (group.layout) {
    case PermissionGroupLayout.List:
      return (
        <div>
          {group.permissions.map((permission) => (
            <PermissionListItem
              key={permission.permissionString}
              permission={permission}
              groupHeadingId={headingId}
            />
          ))}
        </div>
      );

    case PermissionGroupLayout.Grid:
      return (
        <div className="grid grid-cols-4 gap-4">
          {group.permissions.map((permission) => (
            <PermissionGridItem
              key={permission.permissionString}
              permission={permission}
              groupHeadingId={headingId}
            />
          ))}
        </div>
      );

    default:
      throw new Error(`Unknown layout: ${group.layout satisfies never}`);
  }
};
