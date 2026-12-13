"use client";

import Button from "@/modules/common/components/Button";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { ItemPickerMode } from "@/modules/common/components/ItemPicker/ItemPickerMode";
import { ItemPickerPopover } from "@/modules/common/components/ItemPicker/ItemPickerPopover";
import { underlineCharacters } from "@/modules/common/utils/underlineCharacters";
import { RolePanel } from "@/modules/roles/components/RolePicker/RolePanel";
import type { BadgeRole } from "@/modules/roles/queries/getRoles";
import { api } from "@/trpc/react";
import {
  Combobox,
  ComboboxInput,
  ComboboxOption,
  ComboboxOptions,
} from "@headlessui/react";
import type { Citizen } from "@sam-monorepo/database/browser";
import clsx from "clsx";
import Fuse, { type FuseResult } from "fuse.js";
import { useId, useState } from "react";
import { FaCheck, FaTrash, FaUsers } from "react-icons/fa";

/** What the picker offers: `listAllCitizens()` returns exactly this */
type CitizenOption = Pick<Citizen, "id" | "handle" | "deletedAt">;

const DEFAULT_LABEL = "Citizen (Handle)";

interface InputLabel {
  readonly id: string;
  readonly hasOwnLabel: boolean;
}

interface BaseProps {
  readonly className?: string;
  readonly name: string;
  readonly disabled?: boolean;
  readonly autoFocus?: boolean;
  /** Also narrows the role shortcuts. Omit to offer every citizen. */
  readonly selectableCitizenIds?: readonly Citizen["id"][];
  /**
   * The input does not offer these citizens and leaves them out of the
   * selection, also when they change after the first render
   */
  readonly excludedCitizenIds?: readonly Citizen["id"][];
  /**
   * The visible label and the accessible name of the input. Give it when a
   * form has more than one citizen input.
   */
  readonly label?: string;
}

interface SingleProps extends BaseProps {
  readonly multiple?: false;
  readonly defaultValue?: Citizen["id"];
  readonly onChange?: (citizenId: Citizen["id"] | null) => void;
}

interface MultipleProps extends BaseProps {
  readonly multiple: true;
  readonly defaultValue?: Citizen["id"][];
}

type Props = SingleProps | MultipleProps;

export const CitizenInput = ({
  className,
  name,
  disabled,
  multiple,
  defaultValue,
  autoFocus,
  selectableCitizenIds,
  excludedCitizenIds = [],
  label,
  ...props
}: Props) => {
  const [query, setQuery] = useState("");
  const inputId = useId();
  /** Without a label, the input keeps its short accessible name */
  const inputLabel = { id: inputId, hasOwnLabel: label !== undefined };

  const { isPending, data: dataAllCitizens } =
    api.citizens.getAllCitizens.useQuery(undefined);

  if (isPending || !dataAllCitizens)
    return (
      <div className={clsx(className)}>
        <p className="mb-1">{label ?? DEFAULT_LABEL}</p>
        <div className="h-10 animate-pulse rounded-secondary bg-neutral-900" />
      </div>
    );

  const selectableIds = selectableCitizenIds
    ? new Set(selectableCitizenIds)
    : null;
  const excludedIds = new Set(excludedCitizenIds);
  const isSelectable = (citizenId: Citizen["id"]) =>
    (!selectableIds || selectableIds.has(citizenId)) &&
    !excludedIds.has(citizenId);
  const selectableCitizens = dataAllCitizens.filter((citizen) =>
    isSelectable(citizen.id),
  );

  const fuse = new Fuse(selectableCitizens, {
    keys: ["handle"],
    includeMatches: true,
  });

  /**
   * Fuse answers an empty pattern with every record, which would leave the
   * option list permanently open on top of whatever sits below the picker —
   * a pick clears the query, so the list would refill right after each one.
   * An empty result is what the list's `empty:invisible` expects.
   */
  const filteredCitizens = query.trim()
    ? fuse.search(query, { limit: 10 })
    : [];

  return (
    <div className={clsx(className)}>
      <label htmlFor={inputId} className="mb-1 block">
        {label ?? DEFAULT_LABEL}
      </label>

      {multiple ? (
        <Multiple
          name={name}
          query={query}
          setQuery={setQuery}
          filterResult={filteredCitizens}
          defaultValue={
            defaultValue
              ? (defaultValue
                  .map((id) =>
                    selectableCitizens.find((citizen) => citizen.id === id),
                  )
                  .filter(Boolean) as CitizenOption[])
              : undefined
          }
          isSelectable={isSelectable}
          autoFocus={autoFocus}
          inputLabel={inputLabel}
        />
      ) : (
        <Single
          name={name}
          setQuery={setQuery}
          filterResult={filteredCitizens}
          disabled={disabled}
          onChange={"onChange" in props ? props.onChange : undefined}
          defaultValue={
            defaultValue
              ? selectableCitizens.find(
                  (citizen) => citizen.id === defaultValue,
                )
              : undefined
          }
          autoFocus={autoFocus}
          inputLabel={inputLabel}
        />
      )}
    </div>
  );
};

interface ComboboxOptionProps {
  readonly result: FuseResult<CitizenOption>;
}

const ComboboxOptionItem = ({ result }: ComboboxOptionProps) => {
  const { item: citizen, matches } = result;

  return (
    <ComboboxOption
      value={citizen}
      className="group flex cursor-pointer items-center gap-2 rounded-secondary px-2 py-1 select-none data-focus:bg-white/20"
    >
      <FaCheck className="invisible text-sm text-brand-red-500 group-data-selected:visible" />

      <div className="text-sm text-white">
        {underlineCharacters(citizen.handle!, matches?.[0].indices)}
      </div>

      <div className="text-xs text-neutral-500">{citizen.id}</div>
    </ComboboxOption>
  );
};

type SingleComponentProps = Readonly<{
  name: string;
  inputLabel: InputLabel;
  setQuery: (query: string) => void;
  filterResult: FuseResult<CitizenOption>[];
  defaultValue?: CitizenOption;
  disabled?: boolean;
  autoFocus?: boolean;
  onChange?: (citizenId: Citizen["id"] | null) => void;
}>;

const Single = ({
  name,
  inputLabel,
  setQuery,
  filterResult,
  defaultValue,
  disabled,
  autoFocus,
  onChange,
}: SingleComponentProps) => {
  const [selectedCitizen, setSelectedCitizen] = useState<CitizenOption | null>(
    defaultValue || null,
  );

  return (
    <>
      <Combobox
        value={selectedCitizen}
        onChange={(citizen) => {
          setSelectedCitizen(citizen);
          onChange?.(citizen?.id ?? null);
        }}
        onClose={() => setQuery("")}
      >
        <ComboboxInput
          autoFocus={autoFocus}
          id={inputLabel.id}
          aria-label={inputLabel.hasOwnLabel ? undefined : "Citizen"}
          displayValue={(citizen: CitizenOption) => citizen?.handle || ""}
          onChange={(event) => setQuery(event.target.value)}
          className="w-full rounded-secondary bg-neutral-900 py-2 pr-8 pl-2 focus:outline-hidden disabled:opacity-50 data-focus:outline-2 data-focus:-outline-offset-2 data-focus:outline-white/25"
          disabled={disabled}
        />

        <ComboboxOptions
          anchor="bottom"
          // Anchored options default to modal, which marks the rest of an
          // enclosing dialog inert while the popup is open — in multiple
          // mode the popup stays open after selecting, leaving the other
          // form fields unreachable
          modal={false}
          className="z-50 w-(--input-width) rounded-b border border-brand-red-500 bg-black p-1 transition duration-100 ease-in [--anchor-gap:var(--spacing-1)] empty:invisible data-leave:data-closed:opacity-0"
        >
          {filterResult.map((result) => (
            <ComboboxOptionItem key={result.item.id} result={result} />
          ))}
        </ComboboxOptions>
      </Combobox>

      {selectedCitizen && (
        <input type="hidden" name={name} value={selectedCitizen.id} />
      )}
    </>
  );
};

type MultipleComponentProps = Readonly<{
  name: string;
  inputLabel: InputLabel;
  query: string;
  setQuery: (query: string) => void;
  filterResult: FuseResult<CitizenOption>[];
  defaultValue?: CitizenOption[];
  isSelectable: (citizenId: Citizen["id"]) => boolean;
  autoFocus?: boolean;
}>;

const Multiple = ({
  name,
  inputLabel,
  query,
  setQuery,
  filterResult,
  defaultValue,
  isSelectable,
  autoFocus,
}: MultipleComponentProps) => {
  const { isPending, data: dataCitizensGroupedByVisibleRoles } =
    api.citizens.getCitizensGroupedByVisibleRoles.useQuery(undefined);

  const [chosenCitizens, setChosenCitizens] = useState<CitizenOption[]>(
    defaultValue || [],
  );
  /** `excludedCitizenIds` can change after the citizens were chosen */
  const selectedCitizens = chosenCitizens.filter((citizen) =>
    isSelectable(citizen.id),
  );

  const [isRolePickerOpen, setIsRolePickerOpen] = useState(false);

  const selectCitizensOfRole = (roleId: BadgeRole["id"]) => {
    if (!dataCitizensGroupedByVisibleRoles) return;

    const { citizens, roleGroups } = dataCitizensGroupedByVisibleRoles;
    const citizenIdsOfRole = new Set(
      roleGroups.find((group) => group.roleId === roleId)?.citizenIds,
    );

    setChosenCitizens(
      citizens.filter(
        (citizen) =>
          citizenIdsOfRole.has(citizen.id) && isSelectable(citizen.id),
      ),
    );
    setIsRolePickerOpen(false);
  };

  return (
    <>
      <div className="flex gap-2">
        <Combobox
          multiple
          value={selectedCitizens}
          onChange={(citizens) => {
            setChosenCitizens(citizens);
            setQuery("");
          }}
          onClose={() => setQuery("")}
        >
          <ComboboxInput
            autoFocus={autoFocus}
            id={inputLabel.id}
            aria-label={inputLabel.hasOwnLabel ? undefined : "Citizens"}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="w-full rounded-secondary bg-neutral-900 py-2 pr-8 pl-2 focus:outline-hidden data-focus:outline-2 data-focus:-outline-offset-2 data-focus:outline-white/25"
          />

          <ComboboxOptions
            anchor="bottom"
            // See the single-mode options above
            modal={false}
            className="z-50 w-(--input-width) rounded-b border border-brand-red-500 bg-black p-1 transition duration-100 ease-in [--anchor-gap:var(--spacing-1)] empty:invisible data-leave:data-closed:opacity-0"
          >
            {filterResult.map((result) => (
              <ComboboxOptionItem key={result.item.id} result={result} />
            ))}
          </ComboboxOptions>
        </Combobox>

        <ItemPickerPopover
          title="Citizens einer Rolle auswählen"
          trigger={<FaUsers />}
          triggerRender={
            <Button
              type="button"
              title="Citizens einer Rolle auswählen"
              variant="secondary"
              iconOnly
              className="flex-none"
              disabled={isPending}
            />
          }
          open={isRolePickerOpen}
          onOpenChange={setIsRolePickerOpen}
        >
          <RolePanel
            mode={ItemPickerMode.Single}
            selectedRoleIds={[]}
            offeredRoleIds={
              dataCitizensGroupedByVisibleRoles?.roleGroups.map(
                (group) => group.roleId,
              ) ?? []
            }
            onRoleClick={selectCitizensOfRole}
          />
        </ItemPickerPopover>
      </div>

      <p className="mt-1 text-xs text-gray-400">Mehrfachauswahl möglich</p>

      {selectedCitizens.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {selectedCitizens.map((citizen) => (
            <li key={citizen.id} className="flex items-baseline gap-1">
              <CitizenLink citizen={citizen} />

              <button
                type="button"
                onClick={() =>
                  setChosenCitizens((prev) =>
                    prev.filter((c) => c.id !== citizen.id),
                  )
                }
                title="Entfernen"
                className="text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300 enabled:cursor-pointer"
              >
                <FaTrash className="text-xs" />
              </button>

              <input
                key={citizen.id}
                type="hidden"
                name={`${name}[]`}
                value={citizen.id}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
};
