"use client";

import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import type { ReactElement } from "react";
import { deleteGameMfdDashboard } from "../actions/deleteGameMfdDashboard";

interface Props {
  readonly dashboard: {
    readonly id: string;
    readonly name: string;
    readonly isShared: boolean;
  };
  /** Renders the submit button of the form (`type="submit"`) */
  readonly trigger: (isPending: boolean) => ReactElement;
}

/** The action opens the list */
export const DeleteDashboardButton = ({ dashboard, trigger }: Props) => (
  <ConfirmActionButton
    action={deleteGameMfdDashboard}
    hiddenFields={[{ name: "dashboardId", value: dashboard.id }]}
    trigger={trigger}
    title="Dashboard löschen?"
    description={[
      `Willst du „${dashboard.name}“ löschen?`,
      ...(dashboard.isShared
        ? ["Es verschwindet auch für alle, mit denen es geteilt ist."]
        : []),
      "Das lässt sich nicht rückgängig machen.",
    ].join(" ")}
    confirmLabel="Löschen"
  />
);
