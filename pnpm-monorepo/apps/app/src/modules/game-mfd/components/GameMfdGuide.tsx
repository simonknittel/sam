import { Guide } from "@/modules/common/components/Guide/Guide";
import { GuideCard } from "@/modules/common/components/Guide/GuideCard";
import { GuideCardList } from "@/modules/common/components/Guide/GuideCardList";
import {
  GuideFeatureColumns,
  GuideFeatureList,
} from "@/modules/common/components/Guide/GuideFeatureList";
import { GuideHighlight } from "@/modules/common/components/Guide/GuideHighlight";
import { GuideIntro } from "@/modules/common/components/Guide/GuideIntro";
import { GuideSection } from "@/modules/common/components/Guide/GuideSection";
import { GuideStep } from "@/modules/common/components/Guide/GuideStep";
import { GuideStepList } from "@/modules/common/components/Guide/GuideStepList";
import { UiLabel } from "@/modules/common/components/Guide/UiLabel";
import { DESKTOP_COMPANION_REQUIRED_TEXT } from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import {
  FaClock,
  FaDesktop,
  FaGamepad,
  FaGaugeHigh,
  FaHandPointer,
  FaKey,
  FaLayerGroup,
  FaPen,
  FaShareNodes,
  FaTableCellsLarge,
  FaTabletScreenButton,
  FaTowerBroadcast,
  FaUsers,
} from "react-icons/fa6";
import editorScreenshot from "../assets/guide/editor.webp";
import groupScreenshot from "../assets/guide/group.webp";
import overviewScreenshot from "../assets/guide/overview.webp";
import phoneScreenshot from "../assets/guide/phone.webp";
import templatesScreenshot from "../assets/guide/templates.webp";

interface Props {
  readonly className?: string;
}

/** See `docs/architecture/game-mfd.md` for the rules */
export const GameMfdGuide = ({ className }: Props) => (
  <Guide
    subtitle="Wie du dir dein eigenes Cockpit baust und benutzt"
    className={className}
  >
    <GuideIntro
      heading="Dein eigenes Cockpit"
      lead="Das Game MFD zeigt die Daten aus deinem laufenden Spiel wie die Anzeigen in einem Cockpit. Mit den Tasten steuerst du dein Schiff direkt aus SAM."
      highlights={
        <>
          <GuideHighlight icon={FaGaugeHigh} title="Live aus dem Spiel">
            Schilde, Treibstoff, Waffen, dein Charakter und vieles mehr.
          </GuideHighlight>

          <GuideHighlight
            icon={FaTabletScreenButton}
            title="Für den zweiten Bildschirm"
          >
            Am besten öffnest du es auf einem Tablet, einem Handy oder einem
            zweiten Monitor und schaltest auf <UiLabel>Vollbild</UiLabel>.
          </GuideHighlight>

          <GuideHighlight icon={FaShareNodes} title="Mit anderen teilen">
            Andere bekommen nur den Aufbau und sehen darin die Daten aus ihrem
            eigenen Spiel. Deine Daten sehen sie nur in einer Gruppe, und nur
            wenn du sie ihnen freigibst.
          </GuideHighlight>
        </>
      }
      screenshot={overviewScreenshot}
      screenshotAlt="Ein Dashboard für Piloten mit Schilden, Geschwindigkeit, Treibstoff, Warnungen und Tasten für das Schiff"
    />

    <GuideSection
      heading="So startest du"
      lead={DESKTOP_COMPANION_REQUIRED_TEXT}
    >
      <GuideStepList>
        <GuideStep number={1} icon={FaGamepad} title="Game Telemetry">
          Stelle in den Einstellungen von Star Citizen{" "}
          <UiLabel>Game Telemetry</UiLabel> auf <UiLabel>Yes</UiLabel>.
        </GuideStep>

        <GuideStep number={2} icon={FaKey} title="Passphrase">
          Trage die Passphrase aus dem Spiel im SAM Desktop Companion ein und
          schalte dort <UiLabel>Live-Daten hochladen</UiLabel> ein.
        </GuideStep>

        <GuideStep number={3} icon={FaDesktop} title="Aktionen">
          Damit die Tasten in deinem Spiel ankommen, stelle in Star Citizen auch{" "}
          <UiLabel>Game Telemetry Actions</UiLabel> auf <UiLabel>Yes</UiLabel>{" "}
          und schalte im SAM Desktop Companion{" "}
          <UiLabel>Aktionen aus SAM erlauben</UiLabel> ein.
        </GuideStep>
      </GuideStepList>

      <p className="mt-4 ml-4 text-sm text-white/60">
        Den SAM Desktop Companion findest du im{" "}
        <UiLabel icon={FaTowerBroadcast}>Remote Control Program</UiLabel> in der
        oberen Leiste im Tab <UiLabel>Runtimes</UiLabel>.
      </p>
    </GuideSection>

    <GuideSection
      heading="Dein Dashboard einrichten"
      lead="Ein Klick auf einen Screenshot zeigt ihn in voller Größe."
    >
      <GuideFeatureList
        columns={GuideFeatureColumns.Two}
        features={[
          {
            icon: FaTableCellsLarge,
            title: "Vorlagen",
            screenshot: templatesScreenshot,
            screenshotAlt:
              "Der Dialog für ein neues Dashboard mit sechs Vorlagen und einem Namen",
            content:
              "Such dir beim Anlegen eine Vorlage aus. Du kannst sie sofort benutzen und später alles daran ändern.",
          },
          {
            icon: FaPen,
            title: "Bearbeiten",
            screenshot: editorScreenshot,
            screenshotAlt:
              "Ein Dashboard beim Bearbeiten, daneben die Einstellungen des ausgewählten Widgets",
            content: (
              <>
                Über <UiLabel icon={FaPen}>Bearbeiten</UiLabel> fügst du Widgets
                hinzu, verschiebst sie und änderst ihre Größe und Farbe. Unter{" "}
                <UiLabel>Einstellungen</UiLabel> bestimmst du die Abstände und
                teilst dein Dashboard.
              </>
            ),
          },
          {
            icon: FaLayerGroup,
            title: "Seiten",
            screenshot: phoneScreenshot,
            screenshotAlt:
              "Ein schmales Dashboard fürs Handy mit Tasten für zwei Seiten und für den automatischen Wechsel",
            content: (
              <>
                Ein Dashboard kann mehrere Seiten haben, zum Beispiel eine fürs
                Fliegen und eine für zu Fuß. Schaltest du im Widget{" "}
                <UiLabel>PAGES</UiLabel> die Taste <UiLabel>AUTO</UiLabel> ein,
                öffnet sich die passende Seite von selbst.
              </>
            ),
          },
          {
            icon: FaUsers,
            title: "Gruppen",
            screenshot: groupScreenshot,
            screenshotAlt:
              "Drei Widgets GROUP mit den Werten und Tasten von sechs Citizens: als Karten, als Zeilen und als Kacheln",
            content: (
              <>
                Das Widget <UiLabel>GROUP</UiLabel> zeigt dieselben Werte und
                Tasten für jeden, der seine Live-Daten mit dir teilt. Mit{" "}
                <UiLabel>ALL</UiLabel> drückst du eine Taste bei allen
                gleichzeitig, bei denen sie gerade funktioniert.
              </>
            ),
          },
        ]}
      />
    </GuideSection>

    <GuideSection heading="Gut zu wissen">
      <GuideCardList>
        <GuideCard icon={FaHandPointer} title="Tasten zum Halten">
          Tasten mit gelb-schwarzem Rand, zum Beispiel für den Schleudersitz
          oder die Selbstzerstörung, musst du gedrückt halten, bis der Ring voll
          ist. Lässt du vorher los, passiert nichts.
        </GuideCard>

        <GuideCard icon={FaClock} title="Verzögerte Werte">
          Neue Werte kommen nur alle paar Sekunden an. Ein kurzes Signal, zum
          Beispiel für einen Treffer oder eine Rakete, kann deshalb fehlen.
          Achte in einer gefährlichen Lage auf die Warnungen im Spiel. Kommen
          gerade keine neuen Daten an, wird die Anzeige grau, und du siehst, wie
          alt die Werte sind.
        </GuideCard>

        <GuideCard icon={FaShareNodes} title="Geteilte Dashboards">
          Ein Dashboard, das jemand mit dir teilt, kannst du benutzen, aber
          nicht ändern. Dupliziere es, wenn du etwas anpassen möchtest.
        </GuideCard>
      </GuideCardList>
    </GuideSection>
  </Guide>
);
