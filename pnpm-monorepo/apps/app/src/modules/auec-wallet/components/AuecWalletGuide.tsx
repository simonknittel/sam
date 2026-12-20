import { Guide } from "@/modules/common/components/Guide/Guide";
import {
  GuideFeatureColumns,
  GuideFeatureList,
} from "@/modules/common/components/Guide/GuideFeatureList";
import { GuideHighlight } from "@/modules/common/components/Guide/GuideHighlight";
import { GuideIntro } from "@/modules/common/components/Guide/GuideIntro";
import { GuideSection } from "@/modules/common/components/Guide/GuideSection";
import { UiLabel } from "@/modules/common/components/Guide/UiLabel";
import {
  DESKTOP_COMPANION_REQUIRED_TEXT,
  PRIVATE_HISTORY_TEXT,
} from "@/modules/remote-control-program/utils/remoteControlProgramTexts";
import { LIVE_WINDOW_HOURS } from "@sam-monorepo/domain";
import {
  FaCalendarDays,
  FaChartLine,
  FaCodeBranch,
  FaListUl,
  FaMagnifyingGlassPlus,
  FaScaleBalanced,
  FaTowerBroadcast,
  FaUsers,
} from "react-icons/fa6";
import citizensScreenshot from "../assets/guide/citizens.webp";
import logListScreenshot from "../assets/guide/log-list.webp";
import overviewScreenshot from "../assets/guide/overview.webp";
import patchesScreenshot from "../assets/guide/patches.webp";
import rangeScreenshot from "../assets/guide/range.webp";
import tilesScreenshot from "../assets/guide/tiles.webp";
import zoomScreenshot from "../assets/guide/zoom.webp";

interface Props {
  readonly className?: string;
}

/**
 * The rules of the sharing are the rules of the Remote Control Program (see
 * "aUEC Wallet" of `docs/architecture/remote-control-program/README.md`)
 */
export const AuecWalletGuide = ({ className }: Props) => {
  return (
    <Guide
      subtitle="Was das aUEC Wallet zeigt und wie du es benutzt"
      className={className}
    >
      <GuideIntro
        heading="Dein Kontostand im Verlauf"
        lead="Das aUEC Wallet zeigt dir, wie sich dein Kontostand in Star Citizen entwickelt. Neben dem Verlauf als Diagramm siehst du deine Einnahmen, Ausgaben und deinen Gewinn sowie die passenden Einträge aus deinen Game Logs."
        highlights={
          <>
            <GuideHighlight icon={FaChartLine} title="Diagramm">
              Das Diagramm zeigt deinen Kontostand über einen Zeitraum deiner
              Wahl, von den letzten 24 Stunden bis zum gesamten Verlauf.
            </GuideHighlight>

            <GuideHighlight icon={FaScaleBalanced} title="Summen">
              Du siehst deine Einnahmen, Ausgaben und deinen Gewinn im gewählten
              Zeitraum, jeweils im Vergleich zum Zeitraum davor.
            </GuideHighlight>

            <GuideHighlight icon={FaUsers} title="Gemeinsam mit anderen">
              Sieh dir den Kontostand von Citizens an, die ihn mit dir teilen.
            </GuideHighlight>
          </>
        }
        screenshot={overviewScreenshot}
        screenshotAlt="Das aUEC Wallet mit dem Diagramm des Kontostands, den Summen und den Einträgen aus den Game Logs"
      />

      <GuideSection
        heading="So startest du"
        lead={DESKTOP_COMPANION_REQUIRED_TEXT}
      >
        <p className="ml-4 text-white/80">
          Um ihn einzurichten, öffne das{" "}
          <UiLabel icon={FaTowerBroadcast}>Remote Control Program</UiLabel> in
          der oberen Leiste und wechsle im Tab <UiLabel>Runtimes</UiLabel> zu{" "}
          <UiLabel>Desktop Companion</UiLabel>. Danach erscheint dein Kontostand
          hier, während du spielst.
        </p>
      </GuideSection>

      <GuideSection
        heading="Funktionen"
        lead="Ein Klick auf einen Screenshot zeigt ihn in voller Größe."
      >
        <GuideFeatureList
          columns={GuideFeatureColumns.Three}
          features={[
            {
              icon: FaCalendarDays,
              title: "Zeitraum",
              screenshot: rangeScreenshot,
              screenshotAlt:
                "Der Dialog für den Zeitraum mit den Vorlagen und den Feldern Von und Bis",
              content: (
                <>
                  Unter <UiLabel>Zeitraum</UiLabel> wählst du eine Vorlage wie{" "}
                  <UiLabel>30 Tage</UiLabel>, <UiLabel>Letzter Monat</UiLabel>{" "}
                  oder <UiLabel>Aktueller Patch</UiLabel>. Bei{" "}
                  <UiLabel>Von</UiLabel> und <UiLabel>Bis</UiLabel> kannst du
                  auch selbst ein Start- und Enddatum festlegen. Mit{" "}
                  <UiLabel>Aktualisieren</UiLabel> lädst du die neuesten Daten.
                </>
              ),
            },
            {
              icon: FaMagnifyingGlassPlus,
              title: "Zoom",
              screenshot: zoomScreenshot,
              screenshotAlt:
                "Das vergrößerte Diagramm mit dem Button Zoom zurücksetzen",
              content: (
                <>
                  Markiere mit der Maus einen Bereich im Diagramm, um
                  hineinzuzoomen. Mit <UiLabel>Zoom zurücksetzen</UiLabel>{" "}
                  siehst du wieder den ganzen Zeitraum.
                </>
              ),
            },
            {
              icon: FaCodeBranch,
              title: "Patches",
              screenshot: patchesScreenshot,
              screenshotAlt:
                "Das Diagramm mit einer Linie für jeden Patch, einer orangen Linie für den Wipe und einem Wert mit dem Namen seines Patches",
              content: (
                <>
                  Bei <UiLabel>LIVE</UiLabel> markiert eine Linie im Diagramm,
                  wann ein neuer Patch erschienen ist. Bei einem Wipe ist die
                  Linie orange. Zeigst du mit der Maus auf das Diagramm, siehst
                  du, welcher Patch zu dieser Zeit aktuell war. Mit{" "}
                  <UiLabel>Patches anzeigen</UiLabel> blendest du die Linien aus
                  und wieder ein.
                </>
              ),
            },
            {
              icon: FaScaleBalanced,
              title: "Einnahmen und Ausgaben",
              screenshot: tilesScreenshot,
              screenshotAlt:
                "Die Kacheln Einnahmen, Ausgaben, Gewinn und Kontostand mit der Veränderung in Prozent",
              content:
                "Als Einnahmen zählt alles, was deinen Kontostand im Zeitraum erhöht hat, als Ausgaben alles, was ihn gesenkt hat, auch ein Wipe. Die Prozentwerte zeigen die Veränderung gegenüber dem Zeitraum davor.",
            },
            {
              icon: FaListUl,
              title: "Game Logs",
              screenshot: logListScreenshot,
              screenshotAlt:
                "Die Liste der Einträge aus den Game Logs, bei denen es um aUEC geht",
              content:
                "Unter dem Diagramm findest du alle Einträge aus deinen Game Logs im gewählten Zeitraum, bei denen es um aUEC geht, zum Beispiel Einkäufe, Strafen und Belohnungen.",
            },
            {
              icon: FaUsers,
              title: "Andere Citizens",
              screenshot: citizensScreenshot,
              screenshotAlt: `Das aUEC Wallet eines anderen Citizens mit dem Hinweis „nur die letzten ${LIVE_WINDOW_HOURS} Stunden“`,
              content: (
                <>
                  Unter <UiLabel>Citizen</UiLabel> wählst du einen Citizen aus,
                  der seinen Kontostand mit dir teilt. Wenn du nur einen Teil
                  seines Verlaufs sehen darfst, steht hinter dem Namen ein
                  Hinweis wie &bdquo;nur die letzten {LIVE_WINDOW_HOURS}{" "}
                  Stunden&ldquo;.
                </>
              ),
            },
          ]}
        />
      </GuideSection>

      <GuideSection
        heading="Was geteilt wird"
        lead="Im Remote Control Program legst du fest, was hochgeladen wird und wer es sehen darf."
      >
        <div className="ml-4 flex flex-col gap-3 text-white/80">
          <p>
            Andere sehen deinen Kontostand nur, wenn du ihnen deinen{" "}
            <UiLabel>Kontostand</UiLabel> freigibst.{" "}
            <UiLabel>Live-Freigaben</UiLabel> gelten für die letzten{" "}
            {LIVE_WINDOW_HOURS} Stunden, <UiLabel>Verlaufsfreigaben</UiLabel>{" "}
            für alle älteren Daten. {PRIVATE_HISTORY_TEXT}
          </p>

          <p>
            Die Einträge aus deinen Game Logs sehen andere nur, wenn du ihnen
            auch deine <UiLabel>Game Logs</UiLabel> freigibst. In der Liste
            erscheinen nur hochgeladene Einträge. Welche Typen hochgeladen
            werden, legst du unter <UiLabel>Runtimes</UiLabel> ›{" "}
            <UiLabel>Browser</UiLabel> fest.
          </p>

          <p>
            Hochgeladene Daten können nicht gelöscht werden. Freigaben kannst du
            jederzeit bearbeiten und widerrufen.
          </p>
        </div>
      </GuideSection>
    </Guide>
  );
};
