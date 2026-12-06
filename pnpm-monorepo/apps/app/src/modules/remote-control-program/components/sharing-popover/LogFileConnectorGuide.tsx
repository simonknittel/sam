"use client";

import { UiLabel } from "@/modules/common/components/Guide/UiLabel";
import { SUPPORTED_BROWSERS_TEXT } from "../../utils/remoteControlProgramTexts";
import { SharingPopoverCollapsible } from "./SharingPopoverCollapsible";
import {
  SharingPopoverTopic,
  SharingPopoverTopicList,
} from "./SharingPopoverTopic";

interface Props {
  readonly onShowTypes: () => void;
  /** Null while the part is not in the page */
  readonly onShowOlderEntries: (() => void) | null;
}

/** How the owner uses the log file connector */
export const LogFileConnectorGuide = ({
  onShowTypes,
  onShowOlderEntries,
}: Props) => {
  return (
    <SharingPopoverCollapsible heading="Anleitung" summary={null}>
      <SharingPopoverTopicList>
        <SharingPopoverTopic title="Browser">
          <p>{SUPPORTED_BROWSERS_TEXT}</p>
        </SharingPopoverTopic>

        <SharingPopoverTopic title="Ordner">
          <p>
            Wähle den Ordner deiner Star-Citizen-Installation, zum Beispiel{" "}
            {/* A path wraps only after a backslash, not inside a name */}
            <code className="font-mono text-white/90">
              …\
              <wbr />
              Roberts Space Industries\
              <wbr />
              StarCitizen
            </code>
            , oder den Ordner eines Environments wie{" "}
            <code className="font-mono text-white/90">LIVE</code>. Er darf nicht
            unter{" "}
            <code className="font-mono text-white/90">C:\Program Files</code>{" "}
            liegen. Nach einem Neustart des Browsers musst du einmal auf{" "}
            <UiLabel>Zugriff erlauben</UiLabel> klicken.
          </p>
          <p>
            Die Runtime liest in jedem Environment nur{" "}
            <code className="font-mono text-white/90">Game.log</code> und die
            Logs in <code className="font-mono text-white/90">logbackups</code>,
            keine anderen Dateien.
          </p>
        </SharingPopoverTopic>

        <SharingPopoverTopic title="Upload">
          <p>
            Es werden nur Einträge der Typen hochgeladen, die du unter{" "}
            <PartLink onShow={onShowTypes}>Typen hochladen</PartLink> auswählst.
          </p>
          <p>
            Ältere Einträge kannst du unter{" "}
            <PartLink onShow={onShowOlderEntries}>
              Ältere Game Logs hochladen
            </PartLink>{" "}
            nachträglich hochladen.
          </p>
        </SharingPopoverTopic>
      </SharingPopoverTopicList>
    </SharingPopoverCollapsible>
  );
};

interface PartLinkProps {
  readonly onShow: (() => void) | null;
  readonly children: string;
}

/** Opens a part of the tab. Without the part, only its name shows. */
const PartLink = ({ onShow, children }: PartLinkProps) => {
  if (!onShow) return <UiLabel>{children}</UiLabel>;

  return (
    <button
      type="button"
      onClick={onShow}
      className="cursor-pointer text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
    >
      {children}
    </button>
  );
};
