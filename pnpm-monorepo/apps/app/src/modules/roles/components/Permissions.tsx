"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import type { ManagedRole } from "@sam-monorepo/application";
import {
  type ClassificationLevel,
  type NoteType,
} from "@sam-monorepo/database/browser";
import { FaSave } from "react-icons/fa";
import { updateRolePermissions } from "../actions/updateRolePermissions";
import { PermissionTabs } from "./PermissionEditor/PermissionTabs";
import type { RolePickerRole } from "./RolePicker/RolePanel";

interface Props {
  readonly className?: string;
  readonly role: Pick<ManagedRole, "id">;
  readonly noteTypes: NoteType[];
  readonly classificationLevels: ClassificationLevel[];
  readonly allRoles: readonly RolePickerRole[];
}

export const Permissions = ({
  role,
  noteTypes,
  classificationLevels,
  allRoles,
}: Props) => {
  /**
   * The errors show as toasts: when a different user deleted the role, the
   * refresh replaces the page and removes this form.
   */
  const { formAction } = useAction(updateRolePermissions);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={role.id} />

      <PermissionTabs
        noteTypes={noteTypes}
        classificationLevels={classificationLevels}
        allRoles={allRoles}
      />

      <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
        Speichern
      </SubmitButton>
    </form>
  );
};
