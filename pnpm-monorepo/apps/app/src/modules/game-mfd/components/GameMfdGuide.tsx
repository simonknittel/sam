import { Guide } from "@/modules/common/components/Guide/Guide";
import { GuideSection } from "@/modules/common/components/Guide/GuideSection";
import { GuideStep } from "@/modules/common/components/Guide/GuideStep";
import { GuideStepList } from "@/modules/common/components/Guide/GuideStepList";
import { UiLabel } from "@/modules/common/components/Guide/UiLabel";
import { FaDesktop, FaGamepad, FaKey, FaTowerBroadcast } from "react-icons/fa6";

interface Props {
  readonly className?: string;
}

/** See `docs/architecture/game-mfd.md` for the rules */
export const GameMfdGuide = ({ className }: Props) => (
  <Guide
    subtitle="Wie du dir dein eigenes Cockpit baust und benutzt"
    className={className}
  >
    <GuideSection heading="Was du hier siehst">
      <div className="ml-4 flex flex-col gap-3 text-white/80">
        <p>
          Das Game MFD zeigt die Daten aus deinem laufenden Spiel wie die
          Anzeigen in einem Cockpit: Schilde, Treibstoff, Waffen, deinen
          Charakter und vieles mehr. Mit den Tasten steuerst du dein Schiff
          direkt aus SAM.
        </p>

        <p>
          Am besten öffnest du es auf einem Tablet, einem Handy oder einem
          zweiten Bildschirm und schaltest auf <UiLabel>Vollbild</UiLabel>.
        </p>
      </div>
    </GuideSection>

    <GuideSection
      heading="So startest du"
      lead="Die Daten kommen über den SAM Desktop Companion aus deinem Spiel."
    >
      <GuideStepList>
        <GuideStep number={1} icon={FaGamepad} title="Game Telemetry">
          Schalte in den Einstellungen von Star Citizen die Game Telemetry ein.
        </GuideStep>

        <GuideStep number={2} icon={FaKey} title="Passphrase">
          Trage die Passphrase aus dem Spiel im SAM Desktop Companion ein.
        </GuideStep>

        <GuideStep number={3} icon={FaDesktop} title="Aktionen">
          Damit die Tasten in deinem Spiel ankommen, schalte im SAM Desktop
          Companion <UiLabel>Aktionen aus SAM erlauben</UiLabel> ein.
        </GuideStep>
      </GuideStepList>

      <p className="mt-4 ml-4 text-sm text-white/60">
        Den SAM Desktop Companion findest du im{" "}
        <UiLabel icon={FaTowerBroadcast}>Remote Control Program</UiLabel> in der
        oberen Leiste im Tab <UiLabel>Runtimes</UiLabel>.
      </p>
    </GuideSection>

    <GuideSection heading="Dein eigenes Dashboard">
      <div className="ml-4 flex flex-col gap-3 text-white/80">
        <p>
          Such dir eine Vorlage aus und passe sie mit{" "}
          <UiLabel>Bearbeiten</UiLabel> an. Du kannst Widgets hinzufügen,
          verschieben und in der Größe ändern. Auch Farbe und Abstände bestimmst
          du selbst.
        </p>

        <p>
          Ein Dashboard kann mehrere Seiten haben, zum Beispiel eine fürs
          Fliegen und eine für zu Fuß. Zwischen ihnen wechselst du mit dem
          Widget <UiLabel>PAGES</UiLabel>. Schaltest du dort{" "}
          <UiLabel>AUTO</UiLabel> ein, öffnet sich die passende Seite von
          selbst.
        </p>
      </div>
    </GuideSection>

    <GuideSection heading="Gefährliche Tasten">
      <p className="ml-4 text-white/80">
        Tasten mit gelb-schwarzem Rand, zum Beispiel für den Schleudersitz oder
        die Selbstzerstörung, musst du gedrückt halten, bis der Ring voll ist.
        Lässt du vorher los, passiert nichts.
      </p>
    </GuideSection>

    <GuideSection heading="Dashboards teilen">
      <p className="ml-4 text-white/80">
        Du kannst deine Dashboards mit anderen teilen. Sie bekommen nur den
        Aufbau und sehen darin die Daten aus ihrem eigenen Spiel, nie deine. Wer
        etwas ändern möchte, dupliziert das Dashboard.
      </p>
    </GuideSection>
  </Guide>
);
