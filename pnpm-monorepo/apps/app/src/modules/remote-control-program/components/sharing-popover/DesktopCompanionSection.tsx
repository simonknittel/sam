"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import type { DesktopCompanionSignIn } from "@sam-monorepo/api-contract";
import { DESKTOP_COMPANION_OPEN_URL } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { FaDownload, FaGithub, FaUpRightFromSquare } from "react-icons/fa6";
import { BetaBadge } from "./BetaBadge";
import { DesktopCompanionSignInListItem } from "./DesktopCompanionSignInListItem";
import {
  SharingPopoverSection,
  SharingPopoverSubsection,
} from "./SharingPopoverSection";
import {
  SHARING_POPOVER_RUNTIME_TAB_LABELS,
  SharingPopoverRuntimeTab,
} from "./SharingPopoverTab";

/**
 * The newest release always has a program file of this name (see the
 * releases of the repository `sam-desktop-companion`), thus SAM needs no
 * change for a new release
 */
const DOWNLOAD_URL =
  "https://github.com/simonknittel/sam-desktop-companion/releases/latest/download/sam-desktop-companion.exe";

const REPOSITORY_URL = "https://github.com/simonknittel/sam-desktop-companion";

interface Props {
  /** The state of the read of the data of the server */
  readonly serverState: ReactNode;
  /** Undefined while the data of the server loads. The newest first. */
  readonly signIns: readonly DesktopCompanionSignIn[] | undefined;
  /** Undefined while the data of the server loads (see `getSharingPopover()`) */
  readonly canDownload: boolean | undefined;
}

/**
 * During the soft launch, only the users of the Unleash flag
 * `EnableDesktopCompanionDownload` get the download of the Windows program
 * (decision 59). The Linux program is not
 * named (decision 3). The other users see the old text. Before the flag is
 * known, the sub-tab shows neither text, thus the old text never flashes
 * before the download.
 *
 * SAM has no settings of the desktop companion (decision 23), only the
 * sign-ins with their online state. The list shows only when it is not
 * empty. A browser cannot tell whether the program is on this computer, thus
 * the link that opens it (decision 37) shows only when the owner has a
 * sign-in.
 */
export const DesktopCompanionSection = ({
  serverState,
  signIns,
  canDownload,
}: Props) => {
  return (
    <SharingPopoverSection
      heading={
        SHARING_POPOVER_RUNTIME_TAB_LABELS[
          SharingPopoverRuntimeTab.DesktopCompanion
        ]
      }
    >
      {canDownload && <Download />}

      {canDownload === false && (
        <p className="text-sm text-neutral-400">
          Es befindet sich eine Desktop-App in der Beta, die direkt auf deinem
          Rechner läuft anstatt im Browser. Dies ist technisch notwendig, um die
          Game Telemetry von Star Citizen mit dem SAM verbinden zu können. Zudem
          wird hierüber nun ermöglicht, die Game Logs für jene auszuwerten, die
          die Funktion im SAM bisher nicht nutzen konnten.
        </p>
      )}

      {signIns && signIns.length > 0 && <OpenDesktopCompanionLink />}

      {serverState}

      {signIns && signIns.length > 0 && (
        <SharingPopoverSubsection heading="Anmeldungen">
          <ul className="flex flex-col divide-y divide-white/10">
            {signIns.map((signIn) => (
              <DesktopCompanionSignInListItem key={signIn.id} signIn={signIn} />
            ))}
          </ul>
        </SharingPopoverSubsection>
      )}
    </SharingPopoverSection>
  );
};

const Download = () => (
  <>
    <p className="text-sm text-neutral-400">
      Der Desktop Companion läuft direkt auf deinem Rechner statt im Browser. Er
      liest nicht nur deine Game Logs, sondern über die Game Telemetry auch
      Live-Daten aus dem laufenden Spiel.
    </p>

    <div className="flex flex-wrap items-center gap-2">
      <Button2 as="a" href={DOWNLOAD_URL}>
        <FaDownload aria-hidden />
        Für Windows herunterladen
      </Button2>

      <Button2
        as="a"
        href={REPOSITORY_URL}
        target="_blank"
        rel="noreferrer"
        variant={Button2Variant.Secondary}
      >
        <FaGithub aria-hidden />
        GitHub
      </Button2>

      <BetaBadge />
    </div>
  </>
);

/** The program starts, or the copy that runs opens its window */
const OpenDesktopCompanionLink = () => (
  <div className="flex flex-col gap-1">
    <Button2
      as="a"
      href={DESKTOP_COMPANION_OPEN_URL}
      variant={Button2Variant.Secondary}
      className="self-start"
    >
      <FaUpRightFromSquare aria-hidden />
      Desktop Companion öffnen
    </Button2>
    <p className="text-xs text-neutral-500">
      Öffnet den SAM Desktop Companion auf diesem Rechner.
    </p>
  </div>
);
