"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import Note from "@/modules/common/components/Note";
import { useSharingPopoverOpener } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverProvider";
import {
  BROWSER_RUNTIME_LOCATION,
  type SharingPopoverLocation,
} from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { useIsUploadedByDesktopCompanion } from "@/modules/remote-control-program/consumer/useIsUploadedByDesktopCompanion";
import {
  LogFolderState,
  type BrowserRuntimeSnapshot,
} from "@/modules/remote-control-program/runtime/types";
import { useBrowserRuntime } from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import {
  BROWSER_NOT_SUPPORTED_TEXT,
  NO_ENVIRONMENT_FOLDER_TEXT,
  RUNTIME_TAB_NOT_ANSWERING_TEXT,
  SELECT_LOG_FOLDER_TEXT,
} from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import { CapabilityId } from "@sam-monorepo/domain";
import { BrowserRuntimeErrorCode } from "@sam-monorepo/remote-control-program-runtime";
import type { ComponentProps } from "react";
import { FaTowerBroadcast } from "react-icons/fa6";

interface FolderNote {
  readonly type: NonNullable<ComponentProps<typeof Note>["type"]>;
  readonly text: string;
  /** Where the owner changes the state in the sharing popover. Null: the owner cannot change it. */
  readonly location: SharingPopoverLocation | null;
}

/** Null when the browser runtime reads the folder, or did not tell its state yet */
const getFolderNote = ({
  folder,
  isRunning,
  error,
}: BrowserRuntimeSnapshot): FolderNote | null => {
  switch (folder.state) {
    case LogFolderState.Checking:
      return null;

    case LogFolderState.RuntimeTabNotAnswering:
      return {
        type: "warning",
        text: RUNTIME_TAB_NOT_ANSWERING_TEXT,
        location: null,
      };

    case LogFolderState.LoadFailed:
      return {
        type: "warning",
        text: "Dein Log-Ordner konnte nicht geladen werden. Wähle ihn im Remote Control Program bitte noch einmal aus.",
        location: BROWSER_RUNTIME_LOCATION,
      };

    case LogFolderState.NotSupported:
      return {
        type: "warning",
        text: `${BROWSER_NOT_SUPPORTED_TEXT} Du siehst hier nur die Einträge anderer und deine Einträge von anderen Rechnern.`,
        location: null,
      };

    case LogFolderState.NotSelected:
      return {
        type: "info",
        text: `Damit der Log Analyzer auch deine eigenen Einträge anzeigt, braucht das Remote Control Program deinen Log-Ordner. ${SELECT_LOG_FOLDER_TEXT}`,
        location: BROWSER_RUNTIME_LOCATION,
      };

    case LogFolderState.PermissionNeeded:
      return {
        type: "warning",
        text: `Der Browser braucht erneut deine Erlaubnis, um ${folder.name ? `den Ordner „${folder.name}“` : "deinen Log-Ordner"} zu lesen. Du kannst sie im Remote Control Program erteilen.`,
        location: BROWSER_RUNTIME_LOCATION,
      };

    case LogFolderState.Granted:
      if (!isRunning)
        return {
          type: "info",
          text: "Die Runtime ist gestoppt, deshalb werden deine Logs gerade nicht gelesen. Du kannst sie im Remote Control Program starten.",
          location: BROWSER_RUNTIME_LOCATION,
        };

      return error === BrowserRuntimeErrorCode.NoEnvironmentFolder
        ? {
            type: "warning",
            text: NO_ENVIRONMENT_FOLDER_TEXT,
            location: BROWSER_RUNTIME_LOCATION,
          }
        : null;

    default:
      throw new Error(`Unknown folder state: ${folder.state satisfies never}`);
  }
};

/**
 * Tells why the own entries are missing. The Log Analyzer has no own UI for
 * the folder: it opens the sharing popover (see "Sharing popover" of
 * `docs/architecture/remote-control-program/README.md`). While a desktop companion of the
 * user uploads `log_entries`, the own entries come through the relay: then it
 * shows nothing.
 */
export const LogFolderNote = () => {
  const runtime = useBrowserRuntime();
  const opener = useSharingPopoverOpener();
  const folderNote = runtime ? getFolderNote(runtime.state) : null;
  const isUploadedByDesktopCompanion = useIsUploadedByDesktopCompanion(
    CapabilityId.LogEntries,
    folderNote !== null,
  );

  if (!folderNote || isUploadedByDesktopCompanion) return null;

  const { location } = folderNote;

  return (
    <Note
      type={folderNote.type}
      message={
        <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
          <p>{folderNote.text}</p>

          {location && opener && (
            <Button2
              type="button"
              variant={Button2Variant.Secondary}
              onClick={() => opener.open(location)}
            >
              <FaTowerBroadcast />
              Öffnen
            </Button2>
          )}
        </div>
      }
    />
  );
};
