"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import {
  Button2,
  Button2ColorSchema,
  Button2Variant,
} from "@/modules/common/components/Button2";
import type { CollapsibleHandle } from "@/modules/common/components/Collapsible";
import Note from "@/modules/common/components/Note";
import { useRef } from "react";
import toast from "react-hot-toast";
import { FaFolderOpen, FaKey } from "react-icons/fa6";
import {
  LogFolderState,
  type BrowserRuntimeHandle,
  type BrowserRuntimeSnapshot,
} from "../../runtime/types";
import { BROWSER_RUNTIME_ERROR_TEXTS } from "./browserRuntimeTexts";
import { LogEntryTypeSettings } from "./LogEntryTypeSettings";
import { LogFileConnectorGuide } from "./LogFileConnectorGuide";
import { OlderEntriesUpload } from "./OlderEntriesUpload";
import { useRuntimeCommand } from "./useRuntimeCommand";

const READING_TEXT = "Logs werden gelesen …";

const getFolderText = ({ folder }: BrowserRuntimeSnapshot) => {
  switch (folder.state) {
    case LogFolderState.Checking:
      return "Wird geprüft …";

    case LogFolderState.RuntimeTabNotAnswering:
      return "Nicht erreichbar";

    case LogFolderState.NotSupported:
      return "Nicht unterstützt";

    case LogFolderState.LoadFailed:
      return "Nicht verfügbar";

    case LogFolderState.NotSelected:
      return "Nicht ausgewählt";

    case LogFolderState.PermissionNeeded:
      return `${folder.name ?? "Ordner"} (Zugriff nötig)`;

    case LogFolderState.Granted:
      return folder.name ?? "Ausgewählt";

    default:
      throw new Error(`Unknown folder state: ${folder.state satisfies never}`);
  }
};

interface Props {
  readonly runtime: BrowserRuntimeHandle;
}

/**
 * The content of the sub-tab of the log file connector: its folder and its
 * rules of the local access layer
 */
export const LogFileConnectorControl = ({ runtime }: Props) => {
  const { state, commands } = runtime;
  const folderText = getFolderText(state);
  const typesRef = useRef<CollapsibleHandle>(null);
  const olderEntriesRef = useRef<CollapsibleHandle>(null);
  const hasOlderEntries = state.folder.state === LogFolderState.Granted;

  return (
    <div className="flex flex-col gap-3">
      {/* Always in the page, else a screen reader does not announce its first text */}
      <span role="status" className="sr-only">
        {state.isReading ? READING_TEXT : null}
      </span>

      {state.isReading && (
        <p
          aria-hidden
          className="flex items-center gap-2 text-sm text-neutral-500"
        >
          <AsciiSpinner />
          {READING_TEXT}
        </p>
      )}

      <p className="text-sm text-neutral-400">
        Dieser Connector liest die Log-Dateien von Star Citizen und lädt daraus
        neue Einträge der ausgewählten Typen hoch.
      </p>

      <LogFileConnectorGuide
        onShowTypes={() => typesRef.current?.reveal()}
        onShowOlderEntries={
          hasOlderEntries ? () => olderEntriesRef.current?.reveal() : null
        }
      />

      {state.folder.state === LogFolderState.PermissionNeeded && (
        <Note
          type="warning"
          message={`Der Browser braucht erneut deine Erlaubnis, um den Ordner „${state.folder.name}“ zu lesen.`}
        />
      )}

      {state.folder.state === LogFolderState.LoadFailed && (
        <Note
          type="error"
          message="Dein Log-Ordner konnte nicht geladen werden. Wähle ihn bitte noch einmal aus."
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <dl className="grid min-w-0 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm text-neutral-400">
          <dt className="text-neutral-500">Ordner</dt>
          <dd className="flex min-w-0 items-center gap-2">
            <span className="min-w-0 truncate" title={folderText}>
              {folderText}
            </span>

            {state.folder.state === LogFolderState.PermissionNeeded && (
              <OtherFolderButton runtime={runtime} />
            )}
          </dd>
        </dl>

        <FolderButton runtime={runtime} />
      </div>

      {state.error && (
        <Note type="error" message={BROWSER_RUNTIME_ERROR_TEXTS[state.error]} />
      )}

      <LogEntryTypeSettings
        ref={typesRef}
        logEntryTypes={state.localAccess.logEntryTypes}
        onChange={commands.setLogEntryTypes}
      />

      {/* Only the log files of this browser have entries to upload */}
      {hasOlderEntries && (
        <OlderEntriesUpload ref={olderEntriesRef} runtime={runtime} />
      )}
    </div>
  );
};

/** The next step for the folder. One button in one place, thus the focus stays on it after the state changes. */
const getFolderAction = ({ state, commands }: BrowserRuntimeHandle) => {
  switch (state.folder.state) {
    case LogFolderState.PermissionNeeded:
      return {
        label: "Zugriff erlauben",
        icon: <FaKey />,
        command: async () => {
          if (!(await commands.restoreFolderPermission()))
            toast.error(
              "Ohne deine Erlaubnis kann SAM den Log-Ordner nicht lesen.",
            );
        },
        isNextStep: true,
      };

    case LogFolderState.Granted:
      return {
        label: "Ordner ändern",
        icon: <FaFolderOpen />,
        command: commands.selectFolder,
        isNextStep: false,
      };

    case LogFolderState.Checking:
    case LogFolderState.RuntimeTabNotAnswering:
    case LogFolderState.NotSupported:
    case LogFolderState.LoadFailed:
    case LogFolderState.NotSelected:
      return {
        label: "Ordner wählen",
        icon: <FaFolderOpen />,
        command: commands.selectFolder,
        isNextStep: true,
      };

    default:
      throw new Error(
        `Unknown folder state: ${state.folder.state satisfies never}`,
      );
  }
};

const FolderButton = ({ runtime }: Props) => {
  const command = useRuntimeCommand();
  const action = getFolderAction(runtime);

  return (
    <Button2
      type="button"
      variant={
        action.isNextStep ? Button2Variant.Primary : Button2Variant.Secondary
      }
      colorSchema={
        action.isNextStep
          ? Button2ColorSchema.Interaction
          : Button2ColorSchema.InteractionMuted
      }
      disabled={
        command.isPending ||
        runtime.state.folder.state === LogFolderState.Checking
      }
      onClick={() => void command.run(action.command)}
      className="flex-none"
    >
      {command.isPending ? <AsciiSpinner /> : action.icon}
      {action.label}
    </Button2>
  );
};

const OtherFolderButton = ({ runtime }: Props) => {
  const command = useRuntimeCommand();

  return (
    <button
      type="button"
      disabled={command.isPending}
      onClick={() => void command.run(runtime.commands.selectFolder)}
      className="ml-auto flex-none cursor-pointer font-mono text-sm text-interaction-500 uppercase hover:underline focus-visible:underline active:text-interaction-300 disabled:cursor-default disabled:opacity-50"
    >
      Anderer Ordner
    </button>
  );
};
