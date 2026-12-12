"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { SingleRoleBadge } from "@/modules/roles/components/SingleRoleBadge";
import type { Citizen } from "@sam-monorepo/database/browser";
import { DELETED_CITIZEN_LABEL } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactNode } from "react";
import { FaTrash } from "react-icons/fa";
import { AsciiSpinner } from "../AsciiSpinner";
import { CitizenLink } from "../CitizenLink";
import { ConfirmActionButton } from "../ConfirmActionButton";

type ManagerCitizen = Pick<Citizen, "id" | "handle" | "deletedAt">;

interface Props {
  readonly className?: string;
  readonly roleIds: readonly string[];
  readonly citizens: readonly ManagerCitizen[];
  /**
   * Gets the fields `itemId` and `roleId` or `citizenId`. Without it, the list
   * has no buttons.
   */
  readonly removeAction?: (formData: FormData) => Promise<ActionResponse>;
  readonly itemId: string;
}

/** The roles first, then the citizens by handle */
export const ManagerList = ({
  className,
  roleIds,
  citizens,
  removeAction,
  itemId,
}: Props) => {
  if (roleIds.length <= 0 && citizens.length <= 0)
    return <span className="text-neutral-500">-</span>;

  return (
    <ul className={clsx("flex flex-wrap gap-x-3 gap-y-1", className)}>
      {roleIds.map((roleId) => (
        <ManagerChip
          key={roleId}
          removeAction={removeAction}
          hiddenFields={[
            { name: "itemId", value: itemId },
            { name: "roleId", value: roleId },
          ]}
          confirmDescription="Willst du diese Rolle als Manager entfernen?"
        >
          <SingleRoleBadge
            roleId={roleId}
            showPlaceholder
            hiddenRoleTitle="Diese Rolle ist Manager, du darfst sie aber nicht sehen."
          />
        </ManagerChip>
      ))}

      {citizens
        .toSorted((first, second) =>
          (first.handle || first.id).localeCompare(second.handle || second.id),
        )
        .map((citizen) => (
          <ManagerChip
            key={citizen.id}
            removeAction={removeAction}
            hiddenFields={[
              { name: "itemId", value: itemId },
              { name: "citizenId", value: citizen.id },
            ]}
            confirmDescription="Willst du diesen Manager entfernen?"
          >
            {citizen.deletedAt ? (
              <span className="px-2 py-1 text-neutral-500">
                {DELETED_CITIZEN_LABEL}
              </span>
            ) : (
              <CitizenLink
                citizen={citizen}
                className={clsx({ "inline-block px-2 py-1": removeAction })}
              />
            )}
          </ManagerChip>
        ))}
    </ul>
  );
};

interface ManagerChipProps {
  readonly children: ReactNode;
  readonly removeAction: Props["removeAction"];
  readonly hiddenFields: readonly {
    readonly name: string;
    readonly value: string;
  }[];
  readonly confirmDescription: string;
}

const ManagerChip = ({
  children,
  removeAction,
  hiddenFields,
  confirmDescription,
}: ManagerChipProps) => {
  if (!removeAction) return <li className="flex items-center">{children}</li>;

  return (
    <li className="flex items-center rounded-secondary bg-neutral-700/50">
      {children}

      <ConfirmActionButton
        action={removeAction}
        hiddenFields={hiddenFields}
        trigger={(isPending) => (
          <button
            type="submit"
            disabled={isPending}
            className="flex h-full cursor-pointer items-center px-2 text-brand-red-500 outline-offset-2 outline-interaction-700 hover:text-brand-red-300 focus-visible:text-brand-red-300 focus-visible:outline-2 active:text-brand-red-700"
            title="Manager entfernen"
          >
            {isPending ? <AsciiSpinner /> : <FaTrash />}
          </button>
        )}
        title="Manager entfernen?"
        description={confirmDescription}
        confirmLabel="Entfernen"
      />
    </li>
  );
};
