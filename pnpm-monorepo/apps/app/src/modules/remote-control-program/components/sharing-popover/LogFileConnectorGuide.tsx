"use client";

import { UiLabel } from "@/modules/common/components/Guide/UiLabel";
import { SUPPORTED_BROWSERS_TEXT } from "../../utils/remoteControlProgramTexts";
import { SharingPopoverCollapsible } from "./SharingPopoverCollapsible";
import {
  SharingPopoverTopic,
  SharingPopoverTopicList,
} from "./SharingPopoverTopic";

/** How the owner uses the log file connector */
export const LogFileConnectorGuide = () => {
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
            <UiLabel>Typen hochladen</UiLabel> auswählst.
          </p>
          <p>
            Ältere Einträge kannst du unter{" "}
            <UiLabel>Ältere Game Logs hochladen</UiLabel> nachträglich
            hochladen.
          </p>
        </SharingPopoverTopic>
      </SharingPopoverTopicList>
    </SharingPopoverCollapsible>
  );
};
