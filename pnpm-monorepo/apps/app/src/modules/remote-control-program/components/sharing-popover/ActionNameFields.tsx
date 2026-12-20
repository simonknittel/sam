"use client";

import { Collapsible } from "@/modules/common/components/Collapsible";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import {
  CapabilityId,
  GAME_ACTION_CATEGORIES,
  GAME_ACTION_NAMES,
  GAME_ACTIONS,
  type GameActionCategory,
  type GameActionName,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useId, useState } from "react";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";

/** The actions of each category, in the order of the game */
const ACTION_NAMES_BY_CATEGORY: ReadonlyMap<
  GameActionCategory,
  readonly GameActionName[]
> = new Map(
  GAME_ACTION_CATEGORIES.map((category) => [
    category,
    GAME_ACTIONS.filter((action) => action.category === category).map(
      ({ name }) => name,
    ),
  ]),
);

type ChangeActionNames = (
  actionNames: readonly GameActionName[],
  isSelected: boolean,
) => void;

interface Props {
  /** The actions of the grant that the owner changes. Empty for a new grant. */
  readonly currentActionNames: readonly GameActionName[];
}

/**
 * The game actions of a grant for actions (decision 67): a checkbox for each
 * action, for each category of the game and for all actions. The game
 * actions have a high risk, thus the owner selects them explicitly: in a new
 * grant, no action is selected at the start (principle 2).
 */
export const ActionNameFields = ({ currentActionNames }: Props) => {
  const [selectedNames, setSelectedNames] = useState<
    ReadonlySet<GameActionName>
  >(() => new Set(currentActionNames));

  const changeActionNames: ChangeActionNames = (actionNames, isSelected) => {
    setSelectedNames((currentNames) => {
      const names = new Set(currentNames);
      for (const actionName of actionNames)
        if (isSelected) names.add(actionName);
        else names.delete(actionName);
      return names;
    });
  };

  return (
    // A fieldset is at least as wide as its content: without `min-w-0` the
    // columns grow past the popover
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-1">Welche Aktionen gibst du frei?</legend>

      {/* A grant for actions always gives the actions of the game */}
      <input
        type="hidden"
        name={ShareGrantFormField.CapabilityIds}
        value={CapabilityId.GameActions}
      />

      <ActionCheckbox
        label="Alle Aktionen"
        actionNames={GAME_ACTION_NAMES}
        selectedNames={selectedNames}
        onChange={changeActionNames}
      />

      <Collapsible
        heading="Einzelne Aktionen"
        summary={`${selectedNames.size} von ${GAME_ACTIONS.length} ausgewählt`}
      >
        <div className="gap-x-6 sm:columns-2">
          {GAME_ACTION_CATEGORIES.map((category) => (
            <CategoryCheckboxes
              key={category}
              category={category}
              selectedNames={selectedNames}
              onChange={changeActionNames}
            />
          ))}
        </div>
      </Collapsible>
    </fieldset>
  );
};

interface CategoryCheckboxesProps {
  readonly category: GameActionCategory;
  readonly selectedNames: ReadonlySet<GameActionName>;
  readonly onChange: ChangeActionNames;
}

/** One checkbox for the category, and one for each of its actions */
const CategoryCheckboxes = ({
  category,
  selectedNames,
  onChange,
}: CategoryCheckboxesProps) => {
  const actionNames = ACTION_NAMES_BY_CATEGORY.get(category) ?? [];

  return (
    <div
      role="group"
      aria-label={category}
      className="mb-3 flex break-inside-avoid flex-col gap-1"
    >
      <ActionCheckbox
        label={category}
        labelClassName="font-mono text-sm font-bold"
        actionNames={actionNames}
        selectedNames={selectedNames}
        onChange={onChange}
      />

      <ul className="ml-4 flex flex-col gap-1 border-l border-white/10 pl-3">
        {actionNames.map((actionName) => (
          <li key={actionName}>
            <ActionCheckbox
              label={actionName}
              labelClassName="font-mono text-sm"
              actionNames={[actionName]}
              selectedNames={selectedNames}
              onChange={onChange}
              fieldValue={actionName}
            />
          </li>
        ))}
      </ul>
    </div>
  );
};

interface ActionCheckboxProps {
  readonly label: string;
  /** For example monospace for the names of the game */
  readonly labelClassName?: string;
  /** The actions of the checkbox: one action, a category or all */
  readonly actionNames: readonly GameActionName[];
  readonly selectedNames: ReadonlySet<GameActionName>;
  readonly onChange: ChangeActionNames;
  /**
   * The checkbox of one action is a field of the form with the name of the
   * action. The checkboxes of a category and of all actions only change the
   * checkboxes of their actions.
   */
  readonly fieldValue?: GameActionName;
}

const ActionCheckbox = ({
  label,
  labelClassName,
  actionNames,
  selectedNames,
  onChange,
  fieldValue,
}: ActionCheckboxProps) => {
  const id = useId();
  const selectedCount = actionNames.filter((actionName) =>
    selectedNames.has(actionName),
  ).length;

  return (
    <div className="flex items-center gap-2">
      <YesNoCheckbox
        id={id}
        hideLabel
        name={fieldValue && ShareGrantFormField.ActionNames}
        value={fieldValue}
        checked={selectedCount === actionNames.length}
        isIndeterminate={
          selectedCount > 0 && selectedCount < actionNames.length
        }
        onChange={(event) => onChange(actionNames, event.target.checked)}
      />

      <label
        htmlFor={id}
        title={label}
        className={clsx(
          "min-w-0 cursor-pointer truncate hover:text-white active:text-neutral-300",
          labelClassName,
        )}
      >
        {label}
      </label>
    </div>
  );
};
