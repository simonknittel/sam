"use client";

import { runAction } from "@/modules/actions/utils/runAction";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Select } from "@/modules/common/components/form/Select";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { RolePicker } from "@/modules/roles/components/RolePicker/RolePicker";
import { SingleRoleBadge } from "@/modules/roles/components/SingleRoleBadge";
import type { EventTemplateRoleShare } from "@sam-monorepo/application";
import { AccessLevel } from "@sam-monorepo/domain";
import { useId, useState, useTransition, type FormEventHandler } from "react";
import { FaSave, FaTrash } from "react-icons/fa";
import { updateEventTemplateRoleAccess } from "../actions/updateEventTemplateRoleAccess";

/** "Kein Zugriff" is the absence of a grant, so it needs a value of its own */
enum AccessChoice {
  None = "none",
  View = "view",
  Edit = "edit",
  Manage = "manage",
}

const ACCESS_CHOICE_LABELS: Record<AccessChoice, string> = {
  [AccessChoice.None]: "Kein Zugriff",
  [AccessChoice.View]: "Lesen und verwenden",
  [AccessChoice.Edit]: "Bearbeiten",
  [AccessChoice.Manage]: "Verwalten",
};

const toAccessChoice = (level: AccessLevel): AccessChoice => {
  switch (level) {
    case AccessLevel.View:
      return AccessChoice.View;
    case AccessLevel.Edit:
      return AccessChoice.Edit;
    case AccessLevel.Manage:
      return AccessChoice.Manage;
    /** Only a citizen can be the owner */
    case AccessLevel.Owner:
      throw new Error("A role grant cannot have the level Owner");
    default:
      throw new Error(`Unknown access level: ${level satisfies never}`);
  }
};

/** The name of the form field of each choice that gives a grant */
const ROLE_FIELD_NAMES: Record<AccessChoice, string | null> = {
  [AccessChoice.None]: null,
  [AccessChoice.View]: "viewRoleId[]",
  [AccessChoice.Edit]: "editRoleId[]",
  [AccessChoice.Manage]: "manageRoleId[]",
};

interface Entry {
  readonly roleId: string;
  readonly choice: AccessChoice;
}

type StoredShares = readonly EventTemplateRoleShare[];

const toEntries = (roleShares: StoredShares): Entry[] =>
  roleShares.map((share) => ({
    roleId: share.roleId,
    choice: toAccessChoice(share.level),
  }));

const signatureOf = (roleShares: StoredShares) =>
  roleShares
    .map((share) => `${share.roleId}:${share.level}`)
    .toSorted()
    .join(",");

interface SelectableRole {
  readonly id: string;
  readonly name: string;
}

interface Props {
  readonly templateId: string;
  readonly roleShares: StoredShares;
  /** Roles the current user may see (`otherRole;read;roleId=…`) */
  readonly selectableRoles: readonly SelectableRole[];
}

export const EventTemplateRoleAccessEditor = ({
  templateId,
  roleShares,
  selectableRoles,
}: Props) => {
  /**
   * Seeded from the stored shares rather than from the visible roles, so a
   * share with a role the current user cannot see stays listed instead of
   * being dropped on the next save.
   */
  const [entries, setEntries] = useState<Entry[]>(() => toEntries(roleShares));

  /**
   * A save rewrites every grant, so the server comes back with the same shares
   * in a different order. Adopt its answer, but only when the shares really
   * changed — otherwise a re-render would discard edits in progress.
   */
  const serverSignature = signatureOf(roleShares);
  const [renderedSignature, setRenderedSignature] = useState(serverSignature);
  if (renderedSignature !== serverSignature) {
    setRenderedSignature(serverSignature);
    setEntries(toEntries(roleShares));
  }

  const [isPending, startTransition] = useTransition();

  /**
   * Not through `<form action>`: React would reset the selects (see
   * `useAction`)
   */
  const handleSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();

    const formData = new FormData();
    formData.append("templateId", templateId);
    for (const entry of entries) {
      const fieldName = ROLE_FIELD_NAMES[entry.choice];
      if (fieldName) formData.append(fieldName, entry.roleId);
    }

    startTransition(async () => {
      await runAction(updateEventTemplateRoleAccess, formData);
    });
  };

  /**
   * Sorted for display rather than kept in state, so the list reads the same
   * before and after a save and a newly added role lands where it belongs
   * instead of at the bottom. Roles this user cannot see sort by their id.
   */
  const roleNameById = new Map(
    selectableRoles.map((role) => [role.id, role.name]),
  );
  const sortedEntries = entries.toSorted((a, b) =>
    (roleNameById.get(a.roleId) ?? a.roleId).localeCompare(
      roleNameById.get(b.roleId) ?? b.roleId,
    ),
  );

  /**
   * The picker gives the full selection. A new role gets the lowest tier, a
   * deselected role loses its share. A share of a role that this user cannot
   * see stays, because the picker keeps it selected.
   */
  const handleRolesChange = (roleIds: readonly string[]) =>
    setEntries((previous) => [
      ...previous.filter((entry) => roleIds.includes(entry.roleId)),
      ...roleIds
        .filter((roleId) => !previous.some((entry) => entry.roleId === roleId))
        .map((roleId) => ({ roleId, choice: AccessChoice.View })),
    ]);

  const handleChange = (roleId: string, choice: AccessChoice) =>
    setEntries((previous) =>
      previous.map((entry) =>
        entry.roleId === roleId ? { ...entry, choice } : entry,
      ),
    );

  const handleRemove = (roleId: string) =>
    setEntries((previous) =>
      previous.filter((entry) => entry.roleId !== roleId),
    );

  return (
    <form onSubmit={handleSubmit}>
      {entries.length === 0 ? (
        <p className="text-neutral-500">
          Keine Rolle hat Zugriff. Die Vorlage sehen damit nur der Besitzer und
          Nutzer mit der Berechtigung „Events verwalten“.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sortedEntries.map((entry) => (
            <AccessRow
              key={entry.roleId}
              entry={entry}
              isRoleVisible={selectableRoles.some(
                (role) => role.id === entry.roleId,
              )}
              onChange={handleChange}
              onRemove={handleRemove}
            />
          ))}
        </ul>
      )}

      <RolePicker
        mode={ItemPickerMode.Multiple}
        hideChips
        value={entries.map((entry) => entry.roleId)}
        onChange={handleRolesChange}
        className="mt-4"
      />

      <div className="mt-4 flex justify-end">
        <Button2 type="submit" disabled={isPending}>
          {isPending ? <AsciiSpinner /> : <FaSave />}
          Speichern
        </Button2>
      </div>
    </form>
  );
};

interface AccessRowProps {
  readonly entry: Entry;
  readonly isRoleVisible: boolean;
  readonly onChange: (roleId: string, choice: AccessChoice) => void;
  readonly onRemove: (roleId: string) => void;
}

const AccessRow = ({
  entry,
  isRoleVisible,
  onChange,
  onRemove,
}: AccessRowProps) => {
  const selectId = useId();

  return (
    /*
      Wrapping instead of shrinking: the role badge sizes to its name, so a
      long one would otherwise push the controls out of the tile and scroll
      the whole page sideways.
    */
    <li className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 basis-48 overflow-hidden">
        {isRoleVisible ? (
          <SingleRoleBadge roleId={entry.roleId} showPlaceholder />
        ) : (
          <span
            className="inline-flex h-8 items-center rounded-secondary bg-neutral-700/50 px-2 font-mono text-sm text-neutral-400"
            title={entry.roleId}
          >
            Nicht sichtbare Rolle
          </span>
        )}
      </span>

      <div className="flex flex-none items-center gap-2">
        <label htmlFor={selectId} className="sr-only">
          Zugriff
        </label>

        {/* Select is a full-width field, so its width comes from this wrapper */}
        <div className="w-52">
          <Select
            id={selectId}
            value={entry.choice}
            onChange={(event) =>
              onChange(entry.roleId, event.target.value as AccessChoice)
            }
          >
            {Object.values(AccessChoice).map((choice) => (
              <option key={choice} value={choice}>
                {ACCESS_CHOICE_LABELS[choice]}
              </option>
            ))}
          </Select>
        </div>

        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          tooltip="Rolle entfernen"
          onClick={() => onRemove(entry.roleId)}
        >
          <FaTrash />
        </Button2>
      </div>
    </li>
  );
};
