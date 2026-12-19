"use client";

import { DialogForm } from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { DASHBOARD_NAME_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import type { ReactElement } from "react";
import { FaRegCopy } from "react-icons/fa";
import { duplicateGameMfdDashboard } from "../actions/duplicateGameMfdDashboard";

const COPY_SUFFIX = " (Kopie)";

interface Props {
  readonly dashboard: { readonly id: string; readonly name: string };
  readonly trigger: ReactElement;
}

/** The action opens the copy */
export const DuplicateDashboardButton = ({ dashboard, trigger }: Props) => (
  <DialogForm
    trigger={trigger}
    heading="Dashboard duplizieren"
    action={duplicateGameMfdDashboard}
    hiddenFields={[{ name: "sourceDashboardId", value: dashboard.id }]}
    submitLabel="Duplizieren"
    submitIcon={<FaRegCopy />}
  >
    <p className="mb-4 text-sm text-neutral-400">
      Die Kopie gehört dir, und nur du kannst sie sehen.
    </p>

    <TextInput
      name="name"
      label="Name"
      defaultValue={`${dashboard.name.slice(0, DASHBOARD_NAME_MAXIMUM_LENGTH - COPY_SUFFIX.length)}${COPY_SUFFIX}`}
      maxLength={DASHBOARD_NAME_MAXIMUM_LENGTH}
      required
      autoFocus
    />
  </DialogForm>
);
