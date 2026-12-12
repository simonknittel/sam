import {
  PermissionGroupLayout,
  type PermissionEditorGroup,
} from "@sam-monorepo/domain";
import { PermissionFrame } from "./PermissionFrame";
import { PermissionGridItem } from "./PermissionGridItem";
import { PermissionListItem } from "./PermissionListItem";

interface Props {
  readonly group: PermissionEditorGroup;
}

export const PermissionGroupSection = ({ group }: Props) => {
  if (!group.title) return <PermissionGroupItems group={group} />;

  return (
    <PermissionFrame title={group.title}>
      <PermissionGroupItems group={group} />
    </PermissionFrame>
  );
};

const PermissionGroupItems = ({ group }: Props) => {
  switch (group.layout) {
    case PermissionGroupLayout.List:
      return (
        <div>
          {group.permissions.map((permission) => (
            <PermissionListItem
              key={permission.permissionString}
              permission={permission}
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
            />
          ))}
        </div>
      );

    default:
      throw new Error(`Unknown layout: ${group.layout satisfies never}`);
  }
};
