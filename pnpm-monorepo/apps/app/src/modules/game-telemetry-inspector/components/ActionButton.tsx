"use client";

import {
  AlertDialog,
  useSubmitConfirmation,
} from "@/modules/common/components/AlertDialog";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  GAME_ACTIONS_CAPABILITY,
  type GameActionDefinition,
} from "@sam-monorepo/domain";
import { useState, type FormEvent } from "react";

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

interface Props {
  readonly action: GameActionDefinition;
  readonly isPending: boolean;
  readonly onRequest: (holdMilliseconds: number | null) => void;
}

/**
 * One action: its name is the button. A holdable action has a field for the
 * hold time next to it. The form does not use `<form action>`: React resets
 * the hold time after an action.
 */
export const ActionButton = ({ action, isPending, onRequest }: Props) => {
  const destructiveText = DESTRUCTIVE_ACTION_TEXTS[action.name];
  const confirmation = useSubmitConfirmation(destructiveText !== undefined);
  const [holdMilliseconds, setHoldMilliseconds] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    confirmation.onSubmit(event);
    if (event.defaultPrevented) return;

    event.preventDefault();
    confirmation.close();
    onRequest(holdMilliseconds === "" ? null : Number(holdMilliseconds));
  };

  return (
    <li>
      <form
        onSubmit={handleSubmit}
        aria-label={action.name}
        className="flex items-stretch gap-1"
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

        <Button2
          type="submit"
          variant={Button2Variant.Secondary}
          disabled={isPending}
          className="h-8! px-2! normal-case!"
        >
          {isPending && <AsciiSpinner />}
          {action.name}
        </Button2>

        {action.holdable && (
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={GAME_ACTIONS_CAPABILITY.maximumHoldMilliseconds}
            step={1}
            value={holdMilliseconds}
            onChange={(event) => setHoldMilliseconds(event.target.value)}
            placeholder="Hold (ms)"
            aria-label={`Hold von ${action.name} in ms`}
            className="w-24 rounded-secondary border border-neutral-800 bg-neutral-900 px-2 text-sm outline-offset-4 outline-interaction-700 focus-visible:outline-2"
          />
        )}
      </form>
    </li>
  );
};
