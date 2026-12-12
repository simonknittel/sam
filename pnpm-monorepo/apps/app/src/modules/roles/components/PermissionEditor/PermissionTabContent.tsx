"use client";

import Note from "@/modules/common/components/Note";
import type { PermissionEditorTab } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { PermissionGroupSection } from "./PermissionGroupSection";

interface Props {
  readonly tab: PermissionEditorTab;
  /** An editor of rules, below the checkboxes */
  readonly children?: ReactNode;
}

export const PermissionTabContent = ({ tab, children }: Props) => {
  return (
    <div className="flex flex-col gap-4">
      {tab.hint && <Note type="info" message={tab.hint} />}

      {tab.groups.map((group) => (
        <PermissionGroupSection key={group.group} group={group} />
      ))}

      {children}
    </div>
  );
};
