import { Guide } from "@/modules/common/components/Guide/Guide";
import { GuideSection } from "@/modules/common/components/Guide/GuideSection";
import { GuideStep } from "@/modules/common/components/Guide/GuideStep";
import { GuideStepList } from "@/modules/common/components/Guide/GuideStepList";
import { UiLabel } from "@/modules/common/components/Guide/UiLabel";
import { FaDesktop, FaGamepad, FaKey, FaTowerBroadcast } from "react-icons/fa6";

interface Props {
  readonly className?: string;
}

/**
 * The rules of the sharing are the rules of the Remote Control Program (see
 * "Game Telemetry Inspector" of
 * `docs/architecture/remote-control-program/README.md`)
 */
export const GameTelemetryInspectorGuide = ({ className }: Props) => {
  return (
    <Guide
      subtitle="Was der Game Telemetry Inspector zeigt und wie du ihn benutzt"
      className={className}
    >
      <GuideSection heading="Was du hier siehst">
        <div className="ml-4 flex flex-col gap-3 text-white/80">
          <p>
            Der Game Telemetry Inspector zeigt alle Daten, die Star Citizen über
            die Game Telemetry an SAM sendet, so wie sie ankommen. Unter{" "}
            <UiLabel>Aktionen</UiLabel> kannst du jede Aktion auslösen, die das
            Spiel anbietet, und siehst gleich das Ergebnis.
          </p>

          <p>
            Unter <UiLabel>Citizen</UiLabel> wählst du auch Citizens aus, die
            ihre Daten oder ihre Aktionen mit dir teilen. Die{" "}
            <UiLabel>Rohdaten</UiLabel> siehst nur du, und zwar nur deine
            eigenen.
          </p>
        </div>
      </GuideSection>

      <GuideSection
        heading="So startest du"
        lead="Die Daten kommen über den SAM Desktop Companion aus deinem Spiel."
      >
        <GuideStepList>
          <GuideStep number={1} icon={FaGamepad} title="Game Telemetry">
            Schalte in den Einstellungen von Star Citizen die Game Telemetry
            ein.
          </GuideStep>

          <GuideStep number={2} icon={FaKey} title="Passphrase">
            Trage die Passphrase aus dem Spiel im SAM Desktop Companion ein.
          </GuideStep>

          <GuideStep number={3} icon={FaDesktop} title="Aktionen">
            Damit Aktionen aus SAM in deinem Spiel ankommen, schalte im SAM
            Desktop Companion <UiLabel>Aktionen aus SAM erlauben</UiLabel> ein.
          </GuideStep>
        </GuideStepList>

        <p className="mt-4 ml-4 text-sm text-white/60">
          Den SAM Desktop Companion findest du im{" "}
          <UiLabel icon={FaTowerBroadcast}>Remote Control Program</UiLabel> in
          der oberen Leiste im Tab <UiLabel>Runtimes</UiLabel>.
        </p>
      </GuideSection>

      <GuideSection
        heading="Was geteilt wird"
        lead="Im Remote Control Program legst du fest, wer deine Daten sieht und wer Aktionen auslösen darf."
      >
        <div className="ml-4 flex flex-col gap-3 text-white/80">
          <p>
            Andere sehen deine Daten nur mit einer{" "}
            <UiLabel>Live-Freigabe</UiLabel>. Aktionen in deinem Spiel lösen sie
            nur mit einer <UiLabel>Aktionsfreigabe</UiLabel> aus. Damit können
            sie alle Aktionen auslösen, auch die Selbstzerstörung deines
            Schiffs.
          </p>

          <p>
            Wer welche Aktion in deinem Spiel ausgelöst hat, siehst du unter{" "}
            <UiLabel>Letzte Aktionen</UiLabel> und im Remote Control Program im
            Tab <UiLabel>Protokoll</UiLabel>. Freigaben kannst du jederzeit
            widerrufen.
          </p>
        </div>
      </GuideSection>
    </Guide>
  );
};
