"use client";

import {
  AlertDialog,
  useSubmitConfirmation,
} from "@/modules/common/components/AlertDialog";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import type { ActionRequestEntry } from "@/modules/remote-control-program/components/action-log/useActionRequestLog";
import { formatActionResult } from "@/modules/remote-control-program/utils/actionResultTexts";
import {
  ActionResult,
  GAME_ACTIONS_CAPABILITY,
  type GameActionDefinition,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { useState, type FormEvent } from "react";
import { formatTimeWithSeconds } from "../utils/formatTimeWithSeconds";

export enum ActionRunKind {
  /** The request waits for its result */
  Pending = "pending",
  /** The request has a result, also a refusal */
  Completed = "completed",
  /** The request did not reach SAM, or SAM refused it with an error */
  Failed = "failed",
}

export type ActionRun =
  | { readonly kind: ActionRunKind.Pending }
  | {
      readonly kind: ActionRunKind.Completed;
      readonly request: ActionRequestEntry;
    }
  | { readonly kind: ActionRunKind.Failed; readonly message: string };

/**
 * The actions that the owner cannot undo, or that harm the player or the
 * ship. A request asks first.
 */
const DESTRUCTIVE_ACTION_TEXTS: Readonly<Record<string, string>> = {
  v_self_destruct: "Damit startet die Selbstzerstörung des Schiffs.",
  v_eject: "Damit wird der Spieler mit dem Schleudersitz aus dem Schiff katapultiert.",
  v_emergency_exit: "Damit verlässt der Spieler sofort seinen Sitz (Notausstieg).",
  v_jettison_volatile_cargo: "Damit wird die instabile Fracht abgeworfen.",
};

interface Props {
  readonly action: GameActionDefinition;
  /** Null: no request yet */
  readonly run: ActionRun | null;
  readonly onRequest: (holdMilliseconds: number | null) => void;
}

/**
 * One action with its button and the result of its last request. The form
 * does not use `<form action>`: React resets the hold time after an action.
 */
export const ActionRow = ({ action, run, onRequest }: Props) => {
  const destructiveText = DESTRUCTIVE_ACTION_TEXTS[action.name];
  const confirmation = useSubmitConfirmation(destructiveText !== undefined);
  const [holdMilliseconds, setHoldMilliseconds] = useState("");
  const isPending = run?.kind === ActionRunKind.Pending;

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
        className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5"
      >
        <span className="min-w-48 flex-1 font-mono text-sm break-all">
          {action.name}
        </span>

        {action.holdable && (
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={GAME_ACTIONS_CAPABILITY.maximumHoldMilliseconds}
            step={1}
            value={holdMilliseconds}
            onChange={(event) => setHoldMilliseconds(event.target.value)}
            placeholder="Haltezeit in ms"
            aria-label={`Haltezeit von ${action.name} in Millisekunden`}
            className="w-36 rounded-secondary border border-neutral-800 bg-neutral-900 px-2 py-1 text-sm outline-offset-4 outline-interaction-700 focus-visible:outline-2"
          />
        )}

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
          className="h-8! text-sm"
        >
          {isPending && <AsciiSpinner />}
          Auslösen
        </Button2>

        <ActionRunText run={run} />
      </form>
    </li>
  );
};

interface ActionRunTextProps {
  readonly run: ActionRun | null;
}

const ActionRunText = ({ run }: ActionRunTextProps) => {
  if (!run) return null;

  switch (run.kind) {
    case ActionRunKind.Pending:
      return (
        <p role="status" className="w-full text-sm text-neutral-400">
          Wartet auf das Ergebnis …
        </p>
      );

    case ActionRunKind.Completed: {
      const { request } = run;

      return (
        <p
          role="status"
          className={clsx(
            "w-full text-sm",
            request.result === ActionResult.Applied
              ? "text-green-500"
              : "text-yellow-500",
          )}
        >
          {formatActionResult(request.result, request.reason)}
          <span className="text-neutral-500">
            {" "}
            · {formatTimeWithSeconds(request.requestedAt)}
          </span>
        </p>
      );
    }

    case ActionRunKind.Failed:
      return (
        <p role="alert" className="w-full text-sm text-red-500">
          {run.message}
        </p>
      );

    default:
      throw new Error(`Unknown action run: ${run satisfies never}`);
  }
};
