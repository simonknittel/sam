"use client";

import {
  AlertDialog,
  useSubmitConfirmation,
} from "@/modules/common/components/AlertDialog";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  PopoverBaseUI,
  useOptionalPopoverBaseUI,
} from "@/modules/common/components/PopoverBaseUI";
import {
  GAME_ACTIONS_CAPABILITY,
  type GameActionDefinition,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useState, type FormEvent, type ReactNode } from "react";

/**
 * The actions that the owner cannot undo, or that harm the player or the
 * ship. A request asks first.
 */
const DESTRUCTIVE_ACTION_TEXTS: Readonly<Record<string, string>> = {
  v_self_destruct: "Damit startet die Selbstzerstörung des Schiffs.",
  v_eject:
    "Damit wird der Spieler mit dem Schleudersitz aus dem Schiff katapultiert.",
  v_emergency_exit:
    "Damit verlässt der Spieler sofort seinen Sitz (Notausstieg).",
  v_jettison_volatile_cargo: "Damit wird die instabile Fracht abgeworfen.",
};

/** The look of `Button2` (secondary), for the trigger of the popover */
const BUTTON_CLASS_NAME =
  "flex min-h-8 items-center justify-center gap-1 rounded-secondary border border-solid border-interaction-500 bg-transparent px-2 py-1 font-mono text-sm wrap-anywhere text-interaction-500 outline-offset-4 outline-interaction-700 transition-colors not-disabled:cursor-pointer not-disabled:hover:border-interaction-300 not-disabled:hover:text-interaction-300 not-disabled:focus-visible:outline-2 not-disabled:active:scale-95 disabled:opacity-50";

interface Props {
  readonly action: GameActionDefinition;
  readonly isPending: boolean;
  readonly onRequest: (holdMilliseconds: number | null) => void;
}

/**
 * One action: its name is the button. A holdable action opens a popover with
 * the field of the hold time.
 */
export const ActionButton = ({ action, isPending, onRequest }: Props) => {
  const label = (
    <>
      {isPending && <AsciiSpinner />}
      {action.name}
    </>
  );

  if (action.holdable)
    return (
      <li>
        <PopoverBaseUI
          title={action.name}
          trigger={label}
          triggerClassName={BUTTON_CLASS_NAME}
          openOnHover={false}
          side="bottom"
          align="start"
          moveFocusIntoPopup
          disabled={isPending}
          childrenClassName="w-64"
        >
          <ActionForm action={action} onRequest={onRequest}>
            <Button2 type="submit" variant={Button2Variant.Primary}>
              Auslösen
            </Button2>
          </ActionForm>
        </PopoverBaseUI>
      </li>
    );

  return (
    <li>
      <ActionForm action={action} onRequest={onRequest}>
        <Button2
          type="submit"
          variant={Button2Variant.Secondary}
          disabled={isPending}
          className="wrap-anywhere normal-case!"
        >
          {label}
        </Button2>
      </ActionForm>
    </li>
  );
};

interface ActionFormProps {
  readonly action: GameActionDefinition;
  readonly onRequest: (holdMilliseconds: number | null) => void;
  readonly children: ReactNode;
}

/**
 * The form of one action, with the confirmation of a destructive action and,
 * for a holdable action, the field of the hold time. It does not use
 * `<form action>`: React resets the hold time after an action.
 */
const ActionForm = ({ action, onRequest, children }: ActionFormProps) => {
  const destructiveText = DESTRUCTIVE_ACTION_TEXTS[action.name];
  const confirmation = useSubmitConfirmation(destructiveText !== undefined);
  const popover = useOptionalPopoverBaseUI();
  const [holdMilliseconds, setHoldMilliseconds] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    confirmation.onSubmit(event);
    if (event.defaultPrevented) return;

    event.preventDefault();
    confirmation.close();
    popover?.closePopover();
    onRequest(holdMilliseconds === "" ? null : Number(holdMilliseconds));
  };

  return (
    <form
      onSubmit={handleSubmit}
      aria-label={action.name}
      className={clsx(action.holdable && "flex flex-col gap-2")}
    >
      {/* The dialog comes before the trigger (see `ConfirmActionButton`) */}
      {destructiveText !== undefined && (
        <AlertDialog
          isOpen={confirmation.isOpen}
          onClose={confirmation.close}
          title={`${action.name} auslösen?`}
          description={destructiveText}
          confirmLabel="Auslösen"
        />
      )}

      {action.holdable && (
        <label className="flex flex-col gap-1 text-sm">
          Hold (ms)
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={GAME_ACTIONS_CAPABILITY.maximumHoldMilliseconds}
            step={1}
            value={holdMilliseconds}
            onChange={(event) => setHoldMilliseconds(event.target.value)}
            placeholder="Ohne Hold"
            className="rounded-secondary border border-neutral-800 bg-neutral-900 px-2 py-1 text-sm outline-offset-4 outline-interaction-700 focus-visible:outline-2"
          />
        </label>
      )}

      {children}
    </form>
  );
};
