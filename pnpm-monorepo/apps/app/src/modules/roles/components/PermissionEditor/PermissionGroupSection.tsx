"use client";

import {
  PermissionGroupLayout,
  type PermissionEditorGroup,
} from "@sam-monorepo/domain";
import { PermissionGridItem } from "./PermissionGridItem";
import { PermissionListItem } from "./PermissionListItem";

interface Props {
  readonly group: PermissionEditorGroup;
}

export const PermissionGroupSection = ({ group }: Props) => {
  if (!group.title) return <PermissionGroupItems group={group} />;

  return (
    <section>
      <h4 className="font-bold">{group.title}</h4>

      <div className="mt-2 rounded-secondary border border-neutral-700 p-4">
        <PermissionGroupItems group={group} />
      </div>
    </section>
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
