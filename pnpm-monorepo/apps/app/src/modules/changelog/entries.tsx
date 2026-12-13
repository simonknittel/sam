import image20250227Dropdown from "@/modules/changelog/assets/2025-02-27-dropdown.png";
import image20250228PenaltyPoints from "@/modules/changelog/assets/2025-02-28-penalty-points.png";
import image20250302SilcDashboard from "@/modules/changelog/assets/2025-03-02-silc-dashboard.png";
import image20250302SilcOverview from "@/modules/changelog/assets/2025-03-02-silc-overview.png";
import image20250302SilcTransactions from "@/modules/changelog/assets/2025-03-02-silc-transactions.png";
import image20250303SilcAuecConversionRate from "@/modules/changelog/assets/2025-03-03-silc-auec-conversion-rate.png";
import image20250303SilcStatistics from "@/modules/changelog/assets/2025-03-03-silc-statistics.png";
import image20250309LineupCreateChild from "@/modules/changelog/assets/2025-03-09-lineup-create-child.png";
import image20250309LineupGroups from "@/modules/changelog/assets/2025-03-09-lineup-groups.png";
import image20250315EventManagers from "@/modules/changelog/assets/2025-03-15-event-managers.png";
import image20250315LineupEnabled from "@/modules/changelog/assets/2025-03-15-lineup-enabled.png";
import image20250322RequiredVariantsEdit from "@/modules/changelog/assets/2025-03-22-required-variants-edit.png";
import image20250322RequiredVariantsTooltip from "@/modules/changelog/assets/2025-03-22-required-variants-tooltip.png";
import image20250323LineupDragNDrop from "@/modules/changelog/assets/2025-03-23-lineup-dragndrop.png";
import image20250329CitizenHandle from "@/modules/changelog/assets/2025-03-29-citizen-handle.png";
import image20250516CornerstoneImageBrowser from "@/modules/changelog/assets/2025-05-16-cornerstone-image-browser.png";
import image20250529LogAnalyzer from "@/modules/changelog/assets/2025-05-29-log-analyzer.png";
import image20250531Overlay from "@/modules/changelog/assets/2025-05-31-overlay.png";
import image20250609Collapsed from "@/modules/changelog/assets/2025-06-09-collapsed.png";
import image20250609Uncollapsed from "@/modules/changelog/assets/2025-06-09-uncollapsed.png";
import image20250614CmdK from "@/modules/changelog/assets/2025-06-14-cmdk.png";
import image20250906NewLayout from "@/modules/changelog/assets/2025-09-06-new-layout.png";
import image20251007sincome from "@/modules/changelog/assets/2025-10-07-sincome.png";
import image20251013rolesHistory from "@/modules/changelog/assets/2025-10-13-roles-history.png";
import image20260214RoleTooltip from "@/modules/changelog/assets/2026-02-14-role-tooltip.png";
import image20260301CitizenPopover from "@/modules/changelog/assets/2026-03-01-citizen-popover.png";
import image20260510Career from "@/modules/changelog/assets/2026-05-10-career.png";
import image20260510CitizenPopover from "@/modules/changelog/assets/2026-05-10-citizen-popover.png";
import image20260510OverviewTab from "@/modules/changelog/assets/2026-05-10-overview-tab.png";
import image20260510ProfileTile from "@/modules/changelog/assets/2026-05-10-profile-tile.png";
import image20260521Timezones from "@/modules/changelog/assets/2026-05-21-timezones.png";
import image20260731LineupPastePopover from "@/modules/changelog/assets/2026-07-31-lineup-paste-popover.png";
import image20260731LineupPositionActions from "@/modules/changelog/assets/2026-07-31-lineup-position-actions.png";
import image20260801WikiEditor from "@/modules/changelog/assets/2026-08-01-wiki-editor.png";
import image20260801WikiPage from "@/modules/changelog/assets/2026-08-01-wiki-page.png";
import image20260801WikiSearch from "@/modules/changelog/assets/2026-08-01-wiki-search.png";
import image20260816Activity from "@/modules/changelog/assets/2026-08-16-activity.png";
import image20260816CreateModal from "@/modules/changelog/assets/2026-08-16-create-modal.png";
import image20260816PersonalBriefing from "@/modules/changelog/assets/2026-08-16-personal-briefing.png";
import image20260816Settings from "@/modules/changelog/assets/2026-08-16-settings.png";
import image20261030CalendarApp from "@/modules/changelog/assets/2026-10-30-calendar-app.png";
import image20261030CalendarTile from "@/modules/changelog/assets/2026-10-30-calendar-tile.png";
import image20261030EventParticipationDialog from "@/modules/changelog/assets/2026-10-30-event-participation-dialog.png";
import image20261030EventParticipation from "@/modules/changelog/assets/2026-10-30-event-participation.png";
import image20261114LiveStatus from "@/modules/changelog/assets/2026-11-14-live-status.png";
import image20261119EventApplicationRequest from "@/modules/changelog/assets/2026-11-19-event-application-request.png";
import image20261119EventApplicationSettings from "@/modules/changelog/assets/2026-11-19-event-application-settings.png";
import image20261119EventApplications from "@/modules/changelog/assets/2026-11-19-event-applications.png";
import image20261122TaskDetail from "@/modules/changelog/assets/2026-11-22-task-detail.png";
import image20261124Connector from "@/modules/changelog/assets/2026-11-24-connector.png";
import image20261124Grants from "@/modules/changelog/assets/2026-11-24-grants.png";
import image20261124LogAnalyzer from "@/modules/changelog/assets/2026-11-24-log-analyzer.png";
import image20261201Grants from "@/modules/changelog/assets/2026-12-01-grants.png";
import image20261203AuecWallet from "@/modules/changelog/assets/2026-12-03-auec-wallet.png";
import image20261206TaskCompletions from "@/modules/changelog/assets/2026-12-06-task-completions.png";
import {
  ChangelogImage,
  ChangelogImageWidth,
} from "@/modules/changelog/components/ChangelogImage";
import type { ChangelogEntry } from "@/modules/changelog/types";
import { Link } from "@/modules/common/components/Link";
import { SharingPopoverLink } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverLink";
import {
  BROWSER_RUNTIME_LOCATION,
  SharingPopoverTab,
} from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { AiFillAppstore } from "react-icons/ai";
import { FaCopy } from "react-icons/fa";

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    key: "2026-12-13-event-vorlagen-favoriten",
    date: "2026-12-13",
    title: "Event-Vorlagen als Favoriten",
    tags: ["Neu", "Events"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Unter{" "}
          <Link
            href="/app/events/templates"
            className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
          >
            Events › Vorlagen
          </Link>{" "}
          kannst du Vorlagen jetzt mit dem Stern als Favorit speichern, direkt
          in der Liste oder oben auf der Seite einer Vorlage.
        </p>

        <p>
          Deine Favoriten stehen in der Liste ganz oben. Wenn du ein neues Event
          erstellst, findest du sie auch bei der Auswahl der Vorlage zuerst.
        </p>
      </>
    ),
  },

  {
    key: "2026-12-13-manager-fuer-event-vorlagen",
    date: "2026-12-13",
    title: "Manager für Event-Vorlagen",
    tags: ["Neu", "Events"],
    isTracked: true,
    requiresAuth: { resource: "event", action: "read" },
    body: () => (
      <p>
        Im Tab &bdquo;Freigabe&ldquo; gibt es für Rollen die neue Stufe
        &bdquo;Verwalten&ldquo;: Wer eine Rolle mit dieser Stufe hat, ist
        Manager und kann die Vorlage bearbeiten und löschen.
      </p>
    ),
  },

  {
    key: "2026-12-13-besitzer-und-manager-fuer-tasks",
    date: "2026-12-13",
    title: "Besitzer und Manager für Tasks",
    tags: ["Neu", "Tasks"],
    isTracked: true,
    requiresAuth: { resource: "task", action: "read" },
    body: () => (
      <>
        <p>
          Tasks können jetzt Manager haben: einzelne Citizens oder ganze Rollen.
        </p>

        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Manager können den Task wie der Besitzer bearbeiten, Erfüllungen
            bestätigen, ihn abbrechen und weitere Manager eintragen. Du wählst
            sie beim Erstellen unter &bdquo;Manager&ldquo; aus oder fügst sie
            später auf der Seite des Tasks hinzu.
          </li>
          <li>
            Der Besitzer und die Manager bekommen eine Benachrichtigung, wenn
            jemand den Task annimmt oder erfüllt.
          </li>
        </ul>
      </>
    ),
  },

  {
    key: "2026-12-13-wiki-berechtigungen-fuer-citizens",
    date: "2026-12-13",
    title: "Wiki-Berechtigungen für einzelne Citizens",
    tags: ["Neu", "Wiki"],
    isTracked: true,
    body: () => (
      <p>
        In den Berechtigungen einer Wiki-Seite kannst du jetzt neben Rollen auch
        einzelne Citizens auswählen: als Manager, zum Lesen oder zum Bearbeiten.
      </p>
    ),
  },

  {
    key: "2026-12-06-task-completions",
    date: "2026-12-06",
    title: "Wiederholbare Tasks",
    tags: ["Änderung", "Tasks"],
    isTracked: true,
    requiresAuth: { resource: "task", action: "read" },
    body: () => (
      <>
        <p>
          Ein wiederholbarer Task wird nach dem Erfüllen nicht mehr kopiert. Er
          bleibt offen, bis er so oft erfüllt wurde wie vorgesehen.
        </p>

        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Auf der Detailseite siehst du unter &bdquo;Erfüllungen&ldquo; jede
            Erfüllung mit Datum, wer sie bestätigt hat und wer die Belohnung
            bekommen hat.
          </li>
          <li>
            Bei einem öffentlichen Task wird dein Platz nach einer Erfüllung
            wieder frei, und du kannst den Task erneut annehmen.
          </li>
          <li>
            Wer einen Task verwaltet, kann eine versehentlich bestätigte
            Erfüllung zurücknehmen. Die SILC dafür werden dann wieder abgezogen.
          </li>
        </ul>

        <Link href={image20261206TaskCompletions.src}>
          <ChangelogImage
            src={image20261206TaskCompletions}
            alt=""
            isAboveTheFold
          />
        </Link>
      </>
    ),
  },

  {
    key: "2026-12-03-auec-wallet",
    date: "2026-12-03",
    title: "aUEC Wallet",
    tags: ["Neu", "Remote Control Program", "Log Analyzer"],
    isTracked: true,
    requiresAuth: { resource: "remoteControlProgram", action: "use" },
    body: () => (
      <>
        <p>
          Das neue{" "}
          <Link
            href="/app/auec-wallet"
            className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
          >
            aUEC Wallet
          </Link>{" "}
          zeigt dir, wie sich dein Kontostand in Star Citizen entwickelt.
        </p>

        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Ein Diagramm zeigt den Verlauf deines Kontostands. Du kannst einen
            Zeitraum auswählen oder im Diagramm einen Bereich markieren, um
            hineinzuzoomen.
          </li>
          <li>
            Für den gewählten Zeitraum siehst du deine Einnahmen, Ausgaben und
            deinen Gewinn, jeweils im Vergleich zum Zeitraum davor.
          </li>
          <li>Du kannst zwischen LIVE und PTU umschalten.</li>
          <li>Im Diagramm erkennst du, wann ein neuer Patch erschienen ist.</li>
          <li>
            Unter dem Diagramm findest du alle Einträge aus deinen Game Logs,
            bei denen es um aUEC geht, zum Beispiel Einkäufe, Belohnungen und
            Strafen.
          </li>
        </ul>

        <Link href={image20261203AuecWallet.src}>
          <ChangelogImage src={image20261203AuecWallet} alt="" isAboveTheFold />
        </Link>

        <p>
          Deinen Kontostand überträgt der Desktop Companion, während du spielst.
          Den Desktop Companion gibt es allerdings noch nicht für alle.
        </p>

        <p>
          Andere sehen dein aUEC Wallet nur, wenn du ihnen deinen
          &bdquo;Kontostand&ldquo; freigibst. Für Daten, die älter als 8 Stunden
          sind, brauchen sie zusätzlich eine Verlaufsfreigabe. Die Einträge aus
          deinen Game Logs sehen sie nur, wenn du auch die &bdquo;Game
          Logs&ldquo; freigibst. Deine Freigaben verwaltest du unter{" "}
          <SharingPopoverLink location={{ tab: SharingPopoverTab.Grants }}>
            Freigaben
          </SharingPopoverLink>
          .
        </p>

        <p>
          Außerdem erkennt SAM jetzt weitere Einträge in den Game Logs, zum
          Beispiel Antworten von Shops, Betankungen, Raffinerieaufträge und
          Schiff-Claims. Du findest sie in der Kategorie &bdquo;Handel&ldquo;,
          auch im Log Analyzer. Damit sie hochgeladen werden und in deinem aUEC
          Wallet erscheinen, schalte sie unter{" "}
          <SharingPopoverLink location={BROWSER_RUNTIME_LOCATION}>
            Runtimes › Browser
          </SharingPopoverLink>{" "}
          ein.
        </p>
      </>
    ),
  },

  {
    key: "2026-12-01-live-freigaben-und-verlaufsfreigaben",
    date: "2026-12-01",
    title: "Live-Freigaben und Verlaufsfreigaben",
    tags: ["Änderung", "Remote Control Program", "Log Analyzer"],
    isTracked: true,
    requiresAuth: { resource: "remoteControlProgram", action: "use" },
    body: () => (
      <>
        <p>Im Remote Control Program gibt es jetzt zwei Arten von Freigaben:</p>

        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong>Live-Freigaben</strong> gelten für deine Daten der letzten 8
            Stunden, auf Wunsch nur für eine bestimmte Zeit.
          </li>
          <li>
            <strong>Verlaufsfreigaben</strong> gelten für alle älteren Daten,
            auch für die von vor der Freigabe, bis du sie widerrufst. Sie zeigen
            nur Daten, die hochgeladen wurden, während eine Runtime lief. Ältere
            Game Logs kannst du nachträglich hochladen, Vitalwerte,
            Schiffsstatus und Kontostand nicht.
          </li>
        </ul>

        <Link href={image20261201Grants.src}>
          <ChangelogImage src={image20261201Grants} alt="" isAboveTheFold />
        </Link>

        <p>
          Ohne Verlaufsfreigabe sieht niemand außer dir deine Daten, die älter
          als 8 Stunden sind. Bisher konnten alle mit der Berechtigung für den
          Log Analyzer deine älteren Einträge sehen.
        </p>

        <p>
          Alle bisherigen Freigaben wurden widerrufen. Erstelle unter{" "}
          <SharingPopoverLink location={{ tab: SharingPopoverTab.Grants }}>
            Freigaben
          </SharingPopoverLink>{" "}
          neue, wenn andere deine Daten weiterhin sehen sollen.
        </p>
      </>
    ),
  },

  {
    key: "2026-11-26-inbox-automatisch-oeffnen-abschaltbar",
    date: "2026-11-26",
    title: "Automatisches Öffnen der Inbox abschaltbar",
    tags: ["Neu", "Benachrichtigungen"],
    isTracked: true,
    body: () => (
      <p>
        In den{" "}
        <Link
          href="/app/account/notifications"
          className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
        >
          Benachrichtigungseinstellungen
        </Link>{" "}
        deines Accounts kannst du jetzt abschalten, dass sich die Inbox von
        selbst öffnet.
      </p>
    ),
  },

  {
    key: "2026-11-26-remote-control-program",
    date: "2026-11-26",
    title: "Remote Control Program",
    tags: ["Neu", "Remote Control Program", "Log Analyzer"],
    isTracked: true,
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <>
        <p>
          Mit dem{" "}
          <SharingPopoverLink>Remote Control Program</SharingPopoverLink> teilst
          du Daten aus Star Citizen mit anderen. Du findest es in der oberen
          Leiste.
        </p>

        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong>Runtimes</strong> lesen auf deinem Rechner Daten aus Star
            Citizen und laden sie zu SAM hoch. Den Anfang macht dein Browser,
            ein Desktop Companion ist geplant.
          </li>
          <li>
            <strong>Connectors</strong> sind die Datenquellen der Runtimes. Der
            erste liest deine Game Logs. Was davon hochgeladen wird,
            entscheidest du selbst. Alles andere bleibt auf deinem Rechner.
          </li>
          <li>
            <strong>Consumer Apps</strong> zeigen die Daten an, die du und
            andere teilen. Die erste ist der Log Analyzer.
          </li>
          <li>
            <strong>Freigaben</strong> legen fest, wer deine Daten live sehen
            darf: ein bestimmter Citizen, alle mit bestimmten Rollen oder alle,
            die das Remote Control Program nutzen.
          </li>
        </ul>

        <Link href={image20261124Connector.src}>
          <ChangelogImage src={image20261124Connector} alt="" isAboveTheFold />
        </Link>

        <Link href={image20261124Grants.src}>
          <ChangelogImage src={image20261124Grants} alt="" />
        </Link>

        <p>
          Der{" "}
          <Link
            href="/app/tools/log-analyzer"
            className="text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300"
          >
            Log Analyzer
          </Link>{" "}
          ist in das Remote Control Program umgezogen. Deinen Log-Ordner und die
          Typen, die du teilst, wählst du jetzt dort aus. Deine bisherigen
          Einstellungen zum Teilen gelten nicht mehr.
        </p>

        <Link href={image20261124LogAnalyzer.src}>
          <ChangelogImage src={image20261124LogAnalyzer} alt="" />
        </Link>

        <p>
          Für den Log Analyzer brauchst du jetzt auch die Berechtigung
          &bdquo;Remote Control Program nutzen&ldquo;.
        </p>
      </>
    ),
  },

  {
    key: "2026-11-22-task-detailseite-redesign",
    date: "2026-11-22",
    title: "Task-Detailseite Redesign",
    tags: ["Änderung", "Tasks"],
    isTracked: false,
    requiresAuth: { resource: "task", action: "read" },
    body: () => (
      <>
        <p>Die Detailseite eines Tasks wurde neu gestaltet.</p>

        <Link href={image20261122TaskDetail.src}>
          <ChangelogImage src={image20261122TaskDetail} alt="" isAboveTheFold />
        </Link>
      </>
    ),
  },

  {
    key: "2026-11-22-tasks-belohnung-silc-entfernt",
    date: "2026-11-22",
    title: "Task-Belohnung „SILC“ entfernt",
    tags: ["Änderung", "Tasks"],
    isTracked: false,
    body: () => (
      <p>
        Die Belohnung &bdquo;SILC&ldquo;, die der Ersteller eines Tasks von
        seinem Konto zahlt, gibt es nicht mehr. Ein Task hat jetzt als Belohnung
        einen Freitext oder neue SILC.
      </p>
    ),
  },

  {
    key: "2026-11-19-event-teilnahmeanfragen",
    date: "2026-11-19",
    title: "Teilnahmeanfragen für Events",
    tags: ["Neu", "Events"],
    isTracked: true,
    body: () => (
      <>
        <p>Manager können für ein Event Teilnahmeanfragen einschalten.</p>

        <Link href={image20261119EventApplicationSettings.src}>
          <ChangelogImage
            src={image20261119EventApplicationSettings}
            alt=""
            isAboveTheFold
          />
        </Link>

        <p>
          Dann fragst du die Teilnahme an, statt dich direkt anzumelden.
          Optional schreibst du einen Kommentar für die Manager dazu.
        </p>

        <Link href={image20261119EventApplicationRequest.src}>
          <ChangelogImage src={image20261119EventApplicationRequest} alt="" />
        </Link>

        <p>
          Ein Manager nimmt die Anfrage an oder lehnt sie ab. Über beides wirst
          du benachrichtigt. Auch über den MCP-Server sind Teilnahmeanfragen
          möglich.
        </p>

        <Link href={image20261119EventApplications.src}>
          <ChangelogImage src={image20261119EventApplications} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2026-11-18-log-analyzer-fahrzeugzerstoerung",
    date: "2026-11-18",
    title: "Fahrzeugzerstörungen im Log Analyzer",
    tags: ["Neu", "Log Analyzer"],
    isTracked: false,
    body: () => (
      <p>
        Der Log Analyzer zeigt jetzt zerstörte Fahrzeuge in deiner Nähe mit dem
        Grund und dem Verursacher, zum Beispiel eine Kollision oder eine
        Selbstzerstörung.
      </p>
    ),
  },

  {
    key: "2026-11-18-mcp-statistiken",
    date: "2026-11-18",
    title: "Statistiken über MCP",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <p>
        Über den MCP-Server lesen KI-Clients jetzt auch die Statistiken. Dafür
        brauchst du wie in der App Statistiken die Berechtigung &bdquo;Globale
        Statistiken lesen&ldquo;.
      </p>
    ),
  },

  {
    key: "2026-11-18-statistiken-ueberarbeitet",
    date: "2026-11-18",
    title: "Statistiken überarbeitet",
    tags: ["Änderung", "Statistiken"],
    isTracked: false,
    requiresAuth: { resource: "globalStatistics", action: "read" },
    body: () => (
      <p>
        Die App{" "}
        <Link
          href="/app/statistics"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
        >
          Statistiken
        </Link>{" "}
        ist überarbeitet, damit die Bedienung einfacher ist.
      </p>
    ),
  },

  {
    key: "2026-11-17-schiffe-herkunft-und-notiz",
    date: "2026-11-17",
    title: "Herkunft und Notiz für Schiffe",
    tags: ["Neu", "Flotte"],
    isTracked: true,
    body: () => (
      <p>
        Unter{" "}
        <Link
          href="/app/fleet/my-ships"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
        >
          Meine Schiffe
        </Link>{" "}
        gibst du jetzt für jedes Schiff die Herkunft an (Store oder In-game) und
        kannst eine kurze Notiz hinterlegen. Varianten haben jetzt einen
        aktuellen Wert in USD und in aUEC, und die Flotte zeigt die Summe dieser
        Werte pro Herkunft.
      </p>
    ),
  },

  {
    key: "2026-11-16-log-analyzer-aeltere-eintraege-teilen",
    date: "2026-11-16",
    title: "Ältere Einträge im Log Analyzer teilen",
    tags: ["Neu", "Log Analyzer"],
    isTracked: false,
    body: () => (
      <p>
        Wählst du im Log Analyzer einen Zeitraum vor den letzten Tagen, kannst
        du deine älteren Einträge jetzt mit einem Klick nachträglich teilen.
      </p>
    ),
  },

  {
    key: "2026-11-15-ki-agenten",
    date: "2026-11-15",
    title: "KI-Agenten: Plugin für Claude und Skills",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <p>
        Aus der App MCP wird die App{" "}
        <Link
          href="/app/ai-agents"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
        >
          KI-Agenten
        </Link>
        . Dort installierst du jetzt das Plugin für Claude, das den MCP-Server
        und die Skills von SAM in einem Paket enthält. Für andere Clients lädst
        du die Skills herunter oder installierst sie mit <code>npx skills</code>
        .
      </p>
    ),
  },

  {
    key: "2026-11-15-browser-benachrichtigungen-verwalten",
    date: "2026-11-15",
    title: "Browser-Benachrichtigungen verwalten",
    tags: ["Neu", "Benachrichtigungen"],
    isTracked: false,
    body: () => (
      <p>
        Die Benachrichtigungseinstellungen in deinem Account zeigen jetzt, ob
        dein aktueller Browser Benachrichtigungen erhält, und listen alle
        Browser auf, in denen du sie aktiviert hast. Einzelne Browser kannst du
        dort entfernen.
      </p>
    ),
  },

  {
    key: "2026-11-15-log-analyzer-schnellansicht",
    date: "2026-11-15",
    title: "Schnellansicht im Log Analyzer",
    tags: ["Neu", "Log Analyzer"],
    isTracked: false,
    body: () => (
      <p>
        Mit dem Auge neben einem Typ in den Filtern des Log Analyzers zeigst du
        vorübergehend nur die Einträge der gewählten Typen an, auch wenn du sie
        ausgeblendet hast.
      </p>
    ),
  },

  {
    key: "2026-11-14-log-analyzer-live-status",
    date: "2026-11-14",
    title: "Live-Status im Log Analyzer",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Neben den Einträgen zeigt der Log Analyzer jetzt den Live-Status: Für
          dich und jeden Citizen, dessen Einträge du siehst, steht dort, was
          gerade aktiv ist, zum Beispiel der Shard, Zonen, Instanzen und
          laufende Contracts.
        </p>
        <p>
          Nach einem Absturz oder bei nicht geteilten Einträgen können
          Log-Zeilen fehlen. Der Live-Status ist dann eine Schätzung: Ein
          Zustand ohne neue Zeile wird erst als &bdquo;unsicher&ldquo; markiert
          und verschwindet später. Mit &bdquo;Automatisch aktualisieren&ldquo;
          erkennt er auch, wenn dein Spiel nicht mehr läuft.
        </p>

        {/* The screenshot shows the panel in its real size */}
        <ChangelogImage
          src={image20261114LiveStatus}
          alt=""
          className="max-w-98 self-center"
          isAboveTheFold
        />

        <p className="text-sm text-neutral-500">#socialToolsBeforeCIG</p>
      </>
    ),
  },

  {
    key: "2026-11-11-event-einladungen",
    date: "2026-11-11",
    title: "Einladungen zu Events",
    tags: ["Neu", "Events"],
    isTracked: false,
    body: () => (
      <p>
        Manager können Citizen jetzt zu einem Event einladen, mit einer
        optionalen Nachricht. Die Einladung nimmst du in der Benachrichtigung
        oder in der Kachel &bdquo;Meine Teilnahme&ldquo; an oder lehnst sie mit
        einem Kommentar ab.
      </p>
    ),
  },

  {
    key: "2026-11-09-mcp-schiffsmodelle",
    date: "2026-11-09",
    title: "Schiffsmodelle über MCP",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <p>
        Über den MCP-Server verwalten KI-Clients jetzt auch Hersteller, Serien
        und Varianten. Dafür brauchst du wie in den Einstellungen der Flotte die
        Berechtigung &bdquo;Schiffsmodelle verwalten&ldquo;.
      </p>
    ),
  },

  {
    key: "2026-11-05-log-analyzer-zeitraum",
    date: "2026-11-05",
    title: "Zeitraum im Log Analyzer",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <p>
        Im Log Analyzer kannst du jetzt einen Zeitraum auswählen. Außerdem
        erkennt er weitere Events, zum Beispiel Verbrechen und Belohnungen.
      </p>
    ),
  },

  {
    key: "2026-11-03-erforderliche-rollen-fuer-posten",
    date: "2026-11-03",
    title: "Erforderliche Rollen für Posten",
    tags: ["Neu", "Events"],
    isTracked: true,
    body: () => (
      <p>
        Posten in der Aufstellung können jetzt neben einem Schiff auch Rollen
        erfordern. Bei mehreren Rollen legst du fest, ob alle oder eine davon
        nötig sind. Beim Zuweisen siehst du, welche Voraussetzungen einem
        Citizen fehlen.
      </p>
    ),
  },

  {
    key: "2026-11-03-neue-benachrichtigungen",
    date: "2026-11-03",
    title: "Mehr Benachrichtigungen",
    tags: ["Neu", "Benachrichtigungen"],
    isTracked: false,
    body: () => (
      <p>
        Du erfährst jetzt, wenn du einem Posten zugeteilt wirst oder ihn
        verlierst, wenn ein Event verschoben wird und wenn ein Manager auf eine
        Änderung am Briefing hinweist. Manager bekommen neue Bewerbungen, frei
        gewordene Posten und kurz vor dem Beginn An- und Abmeldungen mit. Dazu
        kommen Benachrichtigungen zu Tasks, zur SINcome-Zustimmung, zu neuen
        Leveln und zu Strafpunkten. Die Browser-Benachrichtigungen lassen sich
        in den Einstellungen einzeln abschalten.
      </p>
    ),
  },

  {
    key: "2026-11-01-inbox-oeffnet-sich-selbst",
    date: "2026-11-01",
    title: "Die Inbox öffnet sich selbst",
    tags: ["Änderung", "Benachrichtigungen"],
    isTracked: false,
    body: () => (
      <p>
        Auf dem Desktop öffnet sich die Inbox jetzt von selbst, wenn beim Laden
        der Seite ungelesene Benachrichtigungen da sind oder eine neue
        eintrifft. Nach dem Schließen bleibt sie bis zum nächsten Neuladen oder
        zur nächsten Benachrichtigung zu.
      </p>
    ),
  },

  {
    key: "2026-11-01-event-erinnerung-am-morgen",
    date: "2026-11-01",
    title: "Event-Erinnerung am Morgen",
    tags: ["Neu", "Events", "Benachrichtigungen"],
    isTracked: false,
    body: () => (
      <p>
        Um 7:30 Uhr bekommst du jetzt eine Erinnerung an deine Events für den
        Tag. Die Browser-Benachrichtigung lässt sich in den Einstellungen unter
        „Events“ abschalten.
      </p>
    ),
  },

  {
    key: "2026-10-30-kalender",
    date: "2026-10-30",
    title: "Kalender statt Events",
    tags: ["Änderung", "Kalender", "Dashboard"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Die Kachel &bdquo;Events&ldquo; auf dem Dashboard wurde mit einem
          &bdquo;Kalender&ldquo; ersetzt und zeigt alles der nächsten 7 Tage:
          Events, Geburtstage, die Task-Fristen, dein SILC-Gehalt, das Ende von
          SINcome-Phasen, den Ablauf deiner Strafpunkte und saisonale Events.
        </p>

        <Link href={image20261030CalendarTile.src}>
          <ChangelogImage
            src={image20261030CalendarTile}
            alt=""
            isAboveTheFold
          />
        </Link>

        <Link href={image20261030CalendarApp.src}>
          <ChangelogImage src={image20261030CalendarApp} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2026-10-30-teilnahme-abschaltbar",
    date: "2026-10-30",
    title: "Teilnahme an Events abschaltbar",
    tags: ["Neu", "Events"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Bei Events lässt sich die Teilnahme nun abschalten. Dadurch kann sich
          niemand anmelden, und Aufstellung, Teilnehmer und Flotte sind
          ausgeblendet.
        </p>

        <Link href={image20261030EventParticipation.src}>
          <ChangelogImage src={image20261030EventParticipation} alt="" />
        </Link>

        <p>
          Beim nachträglichen Abschalten werden alle Anmeldungen storniert und
          die Teilnehmer benachrichtigt.
        </p>

        <Link href={image20261030EventParticipationDialog.src}>
          <ChangelogImage src={image20261030EventParticipationDialog} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2026-10-27-erinnerung-an-die-flotte",
    date: "2026-10-27",
    title: "Erinnerung an die Flotte",
    tags: ["Neu", "Flotte", "Benachrichtigungen"],
    isTracked: false,
    body: () => (
      <p>
        Wer mindestens 6 Monate nicht im SAM war, bekommt beim nächsten Besuch
        eine Benachrichtigung, die eigenen Schiffe zu prüfen. Die
        Browser-Benachrichtigung lässt sich in den Einstellungen unter „Flotte“
        abschalten.
      </p>
    ),
  },

  {
    key: "2026-10-27-rollenauswahl-und-tags",
    date: "2026-10-27",
    title: "Einheitliche Rollenauswahl und Rollen-Tags",
    tags: ["Neu", "Änderung", "Rollen"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Überall, wo Rollen ausgewählt werden, gibt es jetzt dieselbe Auswahl:
          eine Suche nach Rollen und Tags, darunter alle Tags und eine Rolle pro
          Zeile. Ein Klick auf einen Tag zeigt nur die Rollen mit diesem Tag.
        </p>
        <p>
          Rollen können jetzt Tags haben. Wer Rollen verwalten darf, verwaltet
          die Tags im IAM unter „Tags“ oder auf der Seite einer Rolle. Auch die
          MCP-Tools für Rollen kennen die Tags.
        </p>
        <p>
          Der Rollenfilter der Citizen-Liste gilt jetzt erst, wenn die Auswahl
          geschlossen wird.
        </p>
      </>
    ),
  },

  {
    key: "2026-10-25-mcp-benachrichtigungen",
    date: "2026-10-25",
    title: "Benachrichtigungen über MCP",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <p>
        Es gibt nun zwei neue MCP-Tools, um die eigenen Benachrichtigungen zu
        lesen und zu verwalten.
      </p>
    ),
  },

  {
    key: "2026-10-25-zwei-faktor-authentifizierung",
    date: "2026-10-25",
    title: "Zwei-Faktor-Authentifizierung",
    tags: ["Änderung"],
    isTracked: true,
    body: () => (
      <p>
        Einige Berechtigungen setzen jetzt voraus, dass die
        Zwei-Faktor-Authentifizierung in Discord aktiviert ist.
      </p>
    ),
  },

  {
    key: "2026-10-25-mcp-lesezugriffe",
    date: "2026-10-25",
    title: "Lesezugriffe im System Log",
    tags: ["MCP", "System Log"],
    isTracked: false,
    body: () => (
      <p>
        Das Lesen von Daten über den MCP-Server erzeugt jetzt ebenfalls Einträge
        im{" "}
        <Link
          href="/app/system-log"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
        >
          System Log
        </Link>
        : einen pro Aufruf eines lesenden Tools.
      </p>
    ),
  },

  {
    key: "2026-10-25-mcp-skills",
    date: "2026-10-25",
    title: "Skills over MCP",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Der MCP-Server liefert nun Agent Skills aus (Skills over MCP). Sie
          beinhalten Informationen über das SAM, die einzelnen Apps und
          Berechtigungen.
        </p>
      </>
    ),
  },

  {
    key: "2026-10-25-mcp-nutzung",
    date: "2026-10-25",
    title: "Nutzung des MCP-Servers",
    tags: ["Neu", "Statistiken"],
    isTracked: false,
    body: () => (
      <p>
        Die{" "}
        <Link
          href="/app/statistics"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
        >
          Statistiken
        </Link>{" "}
        zeigen jetzt auch die Nutzung des MCP-Servers im Diagramm
        &bdquo;MCP-Nutzung&ldquo;. Das Lesen von Daten wird aktuell nicht
        einberechnet.
      </p>
    ),
  },

  {
    key: "2026-10-24-mcp-rollen",
    date: "2026-10-24",
    title: "Rollen bearbeiten",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Über den MCP-Server bearbeiten KI-Clients jetzt auch Rollen: den
          Namen, die Beschreibung, die Inaktivitätsregeln, die Stufen und die
          Berechtigungen. Dafür brauchst du wie in der Rollenverwaltung die
          Berechtigung &bdquo;Rollen inkl. Berechtigungen verwalten&ldquo;. Ein
          weiteres Tool gibt dem Client alle Berechtigungen mit den
          Beschreibungen aus der Rollenverwaltung, damit er weiß, was eine
          Berechtigung bewirkt.
        </p>

        <p>
          In der Rollenverwaltung zeigt die Berechtigungsmatrix jetzt auch
          &bdquo;Citizen löschen&ldquo;. Wenn du eine Rolle auf einen Namen
          umbenennst, den schon eine andere Rolle hat, bekommst du jetzt einen
          passenden Hinweis.
        </p>
      </>
    ),
  },

  {
    key: "2026-10-24-mcp-app",
    date: "2026-10-24",
    title: "Eigene App und Tools für jeden Client",
    tags: ["Neu", "MCP"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Die MCP-Einstellungen sind aus dem Account in die neue App{" "}
          <Link
            href="/app/ai-agents"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
          >
            MCP
          </Link>{" "}
          umgezogen. Dort wählst du die Tools jetzt für jeden verbundenen Client
          einzeln. Deine bisherige Auswahl gilt für alle Clients, die schon
          verbunden sind.
        </p>

        <p>
          Damit du zwei Verbindungen desselben Clients unterscheiden kannst,
          gibst du einem Client einen eigenen Namen, zum Beispiel den Namen des
          Geräts. Die neue Spalte &bdquo;Browser&ldquo; zeigt, mit welchem
          Browser du den Zugriff erlaubt hast. Den Namen und die Tools wählst du
          auch schon, wenn du den Zugriff erlaubst.
        </p>
      </>
    ),
  },

  {
    key: "2026-10-24-manuelle-benachrichtigungen",
    date: "2026-10-24",
    title: "Manuelle Benachrichtigungen",
    tags: ["Neu", "Benachrichtigungen"],
    isTracked: false,
    body: () => (
      <p>
        Mit der neuen App &bdquo;Benachrichtigungen&ldquo; sendest du
        Benachrichtigungen mit eigenem Titel und Text an einzelne Citizens oder
        an alle Mitglieder einer Rolle. Die Empfänger bekommen sie wie jede
        andere Benachrichtigung im SAM und als Web Push.
      </p>
    ),
  },

  {
    key: "2026-10-18-mcp-server",
    date: "2026-10-18",
    title: "MCP-Server für KI-Clients",
    tags: ["Neu", "MCP"],
    isTracked: true,
    body: () => (
      <>
        <p>
          SAM hat jetzt einen MCP-Server. Damit verbindest du KI-Clients wie
          Claude mit SAM und kannst sie zum Beispiel nach Events, Tasks oder
          Wiki-Seiten fragen.
        </p>

        <p>
          Die Tools arbeiten mit deinen eigenen Rollen: Ein Client darf nur, was
          du in SAM selbst darfst. Unter{" "}
          <Link
            href="/app/ai-agents"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
          >
            Account &rarr; MCP
          </Link>{" "}
          findest du die Anleitung zum Verbinden, trennst verbundene Clients und
          deaktivierst einzelne Tools.
        </p>

        <p>
          Der MCP-Server erfordert die neue Berechtigung &quot;MCP-Server
          nutzen&quot;. Nur Rollen mit dieser Berechtigung können den MCP-Server
          nutzen.
        </p>
      </>
    ),
  },

  {
    key: "2026-10-13-human-resources-einstellung",
    date: "2026-10-13",
    title: "Human-Resources-Rollen festlegen",
    tags: ["Neu", "IAM"],
    isTracked: false,
    requiresAuth: { resource: "role", action: "manage" },
    body: () => (
      <p>
        Unter{" "}
        <Link
          href="/app/iam/settings"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300 active:text-interaction-700"
        >
          IAM &gt; Einstellungen
        </Link>{" "}
        legst du jetzt fest, welche Rollen zu Human Resources gehören. Auf der
        Freigabe-Seite zeigt ein Klick auf &bdquo;Human Resources&ldquo; dann
        die Handles der Mitglieder mit diesen Rollen, damit neue Mitglieder
        wissen, an wen sie sich wenden können.
      </p>
    ),
  },

  {
    key: "2026-10-12-willkommen-und-geburtstag",
    date: "2026-10-12",
    title: "Willkommensgruß und Geburtstagsbanner",
    tags: ["Neu", "Dashboard", "Benachrichtigungen"],
    body: () => (
      <>
        <p>
          Neue Mitglieder sehen am Tag ihres ersten Besuchs einen
          Willkommensgruß auf dem Dashboard und bekommen eine Benachrichtigung.
          Beide führen zu &bdquo;Erste Schritte&ldquo;, den kurzen Touren durch
          das SAM.
        </p>

        <p>
          An deinem Geburtstag zeigt das Dashboard jetzt außerdem ein eigenes
          Banner mit Glückwünschen. Treffen mehrere Anlässe auf einen Tag, zeigt
          das Dashboard nur einen: Willkommen vor Geburtstag vor saisonalem
          Gruß.
        </p>
      </>
    ),
  },

  {
    key: "2026-10-11-task-benachrichtigungen",
    date: "2026-10-11",
    title: "Benachrichtigungen bei neuen und gelöschten Tasks",
    tags: ["Neu", "Tasks", "Benachrichtigungen"],
    body: () => (
      <>
        <p>
          Wird ein neuer öffentlicher Task erstellt, den du annehmen kannst,
          bekommst du jetzt eine Benachrichtigung. Erfordert der Task bestimmte
          Rollen, werden nur Citizens mit einer dieser Rollen benachrichtigt.
        </p>

        <p>
          Wird ein offener Task gelöscht, der dir zugewiesen ist, bekommst du
          ebenfalls eine Benachrichtigung.
        </p>

        <p>
          Browser-Benachrichtigungen dafür lassen sich in den{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Einstellungen
          </Link>{" "}
          deaktivieren.
        </p>
      </>
    ),
  },

  {
    key: "2026-09-27-neue-tasks-und-events",
    date: "2026-09-27",
    title: "Neu-Markierung",
    tags: ["Tasks", "Events", "Neu"],
    body: () => (
      <>
        <p>
          Neue Tasks und Events, die du noch nicht geöffnet hast, sind jetzt mit
          &bdquo;Neu&ldquo; markiert. Die Markierung verschwindet, sobald du die
          Details öffnest oder auf &bdquo;Neu&ldquo; klickst.
        </p>

        <p>
          Die Kachel &bdquo;Neue Tasks&ldquo; auf dem Dashboard zeigt jetzt
          deine ungelesenen Tasks. In den Listen der Tasks und Events kannst du
          nach dem Status &bdquo;Neu&ldquo; filtern. Im Apps-Menü zeigen Tasks
          und Events einen Punkt, solange es dort etwas Neues für dich gibt.
        </p>
      </>
    ),
  },

  {
    key: "2026-09-17-log-analyzer-neue-events",
    date: "2026-09-17",
    title: "Neue Events",
    tags: ["Log Analyzer", "Neu"],
    body: () => (
      <>
        <p>Der Log Analyzer erkennt nun diverse weitere Events.</p>
      </>
    ),
  },

  {
    key: "2026-09-01-log-analyzer-teilen",
    date: "2026-09-01",
    title: "Einträge mit anderen teilen",
    tags: ["Log Analyzer", "Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Im Log Analyzer findest du jetzt den Button &bdquo;Teilen&ldquo;. Dort
          kannst du zwei Dinge unabhängig voneinander aktivieren: das Teilen
          deiner eigenen Einträge und die Anzeige der Einträge anderer Citizens.
        </p>

        <p>
          Beim Teilen werden die erkannten Events der von dir ausgewählten Typen
          auf den Server hochgeladen. Die restlichen Events in deinen Logs
          verlassen deinen Computer nicht. Geteilte Einträge sind für andere mit
          Zugriff auf den Log Analyzer sichtbar. Das Deaktivieren stoppt weitere
          Uploads.
        </p>

        <p>
          Mit aktivierter Anzeige siehst du die Einträge anderer Citizens
          zusammen mit deinen eigenen in einer gemeinsamen Historie. Die Spalte
          &bdquo;Reporter&ldquo; zeigt, von wem ein Eintrag stammt.
        </p>
      </>
    ),
  },

  {
    key: "2026-09-01-event-als-vorlage-speichern",
    date: "2026-09-01",
    title: "Event als Vorlage speichern",
    tags: ["Events", "Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Ein Event lässt sich nun in eine Event-Vorlage überführen. Unter
          &ldquo;Einstellungen&rdquo; findest du dazu im Bereich
          &ldquo;Aktionen&rdquo; den Button &ldquo;Als Vorlage speichern&rdquo;.
        </p>

        <p>
          Die neue Vorlage übernimmt Beschreibung, Titelbild, Sichtbarkeit,
          Aufstellung, Briefing und die Discord-Veröffentlichung des Events.
          Teilnehmer und die Besetzung der Aufstellung werden nicht übernommen.
        </p>
      </>
    ),
  },

  {
    key: "2026-09-01-event-manager-aktivitaet",
    date: "2026-09-01",
    title: "Managerwechsel in der Aktivität",
    tags: ["Events", "Änderung"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Der Reiter &bdquo;Aktivität&ldquo; eines Events zeigt jetzt auch, wer
          einen Manager hinzugefügt oder entfernt hat.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-27-wiki-blockmenue-per-klick",
    date: "2026-08-27",
    title: "Menüs öffnen per Klick",
    tags: ["Änderung", "Wiki"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Im Wiki-Editor erscheinen sämtliche Menüs jetzt erst, wenn du das
          dazugehörige Element anklickst &ndash; nicht mehr schon beim
          Überfahren mit der Maus.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-26-vererbungsmatrix",
    date: "2026-08-26",
    title: "Vererbungsmatrix",
    tags: ["Rollen", "Neu"],
    isTracked: true,
    requiresAuth: { resource: "role", action: "manage" },
    body: () => (
      <p>
        Unter{" "}
        <Link
          href="/app/iam/inheritance-matrix"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
        >
          IAM &gt; Vererbungsmatrix
        </Link>{" "}
        gibt es nun eine Darstellung aller Rollen und ihrer Vererbungen in
        Matrixform. Wie in der Berechtigungsmatrix lässt sich jede Vererbung
        direkt in der Matrix setzen und wieder entfernen. Eine markierte Zelle
        bedeutet: Die Rolle der Zeile erhält alle Berechtigungen der Rolle der
        Spalte.
      </p>
    ),
  },

  {
    key: "2026-08-25-erste-schritte",
    date: "2026-08-25",
    title: "Erste Schritte: Lerne das SAM mit kurzen Touren kennen",
    tags: ["Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Oben in der Leiste gibt es einen neuen Bereich &bdquo;Erste
          Schritte&ldquo; (auf dem Handy im Apps-Menü). Dort findest du kurze
          Touren, die dir ausgewählte Teile des SAM erklären &ndash; zum
          Beispiel unsere Events, das Flottenmanagement, die
          Browserbenachrichtigungen, den Avatar Creator und dein Profil.
        </p>

        <p>
          Jede Tour besteht aus wenigen Schritten und zeigt dir direkt auf der
          jeweiligen Seite, wo du klicken musst. Du kannst jede Tour jederzeit
          beenden und später fortsetzen, einzelne oder alle Aufgaben
          überspringen und abgeschlossene Touren beliebig oft wiederholen.
          Welche Aufgaben du siehst, hängt von deinen Berechtigungen ab.
        </p>
      </>
    ),
  },
  {
    key: "2026-08-25-profil-zeitzone-und-geburtstag",
    date: "2026-08-25",
    title: "Zeitzone, Geburtstag und ein größeres Citizen-Profil",
    tags: ["Spynet", "Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Unter{" "}
          <Link
            href="/app/account/profile"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Account / Profil
          </Link>{" "}
          kannst du ab sofort deine Zeitzone und deinen Geburtstag angeben.
          Beides ist freiwillig und jederzeit wieder löschbar. Vom Geburtstag
          werden nur Tag und Monat gespeichert, kein Jahr.
        </p>

        <p>
          Das Citizen-Popover &ndash; das kleine Fenster, das beim Hover eines
          Citizen-Handles aufgeht &ndash; zeigt jetzt zusätzlich: das
          Discord-Avatar, den SILC-Kontostand mit dem monatlichen Gehalt, die
          Strafpunkte, die Anzahl der Schiffe sowie Zeitzone samt aktueller
          Ortszeit und Geburtstag. Was du davon siehst, hängt wie gewohnt von
          deinen Berechtigungen ab.
        </p>

        <p>
          Neu ist außerdem die Übersicht{" "}
          <Link
            href="/app/spynet/birthdays"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Spynet / Geburtstage
          </Link>
          . Dort steht jeder Citizen mit seinem nächsten Geburtstag, sortiert
          nach dem, der als Nächstes dran ist.
        </p>

        <p>
          Wer seinen Geburtstag angibt, bekommt an diesem Tag um Mitternacht in
          der eigenen Zeitzone einen Geburtstagsgruß. Die Benachrichtigung lässt
          sich unter Account / Benachrichtigungen in der Gruppe
          &bdquo;Spynet&ldquo; abschalten.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-24-formatierung-in-eventbeschreibungen",
    date: "2026-08-24",
    title: "Formatierung in Eventbeschreibungen",
    tags: ["Events", "Änderung"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Die Kurzbeschreibung eines Events und einer Eventvorlage lässt sich ab
          sofort formatieren. Möglich sind genau die Formatierungen, die auch
          Discord kennt: fett, kursiv, unterstrichen, durchgestrichen, Code,
          Überschriften, Zitate, Listen und Links. Alles andere &ndash; zum
          Beispiel eine Tabelle &ndash; bleibt als Zeichen stehen, genau wie auf
          Discord.
        </p>

        <p>
          Der Kalenderexport (ICS-Datei, Google Calendar, Microsoft Outlook)
          entfernt die Formatierungszeichen wieder. Im Kalendereintrag steht
          also weiterhin reiner Text.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-22-events-auf-discord-veroeffentlichen",
    date: "2026-08-22",
    title: "Events auf Discord veröffentlichen",
    tags: ["Events", "Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Events, die im SAM erstellt werden, lassen sich ab sofort zusätzlich
          in Discord veröffentlichen. Die Option findest du beim Erstellen eines
          Events sowie jederzeit danach unter Einstellungen des Events.
        </p>

        <p>
          Titel, Kurzbeschreibung, Zeitraum und Titelbild werden danach
          automatisch nach Discord übertragen.
        </p>

        <p>
          Anmeldungen bleiben getrennt: wer auf Discord zusagt, ist damit nicht
          hier angemeldet und umgekehrt.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-22-teilnehmer-verwalten",
    date: "2026-08-22",
    title: "Teilnehmer manuell verwalten",
    tags: ["Events", "Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Manager eines Events können unter &ldquo;Teilnehmer&rdquo; ab sofort
          selbst Citizen anmelden und wieder abmelden.
        </p>

        <p>Die betroffenen Citizen werden benachrichtigt.</p>
      </>
    ),
  },

  {
    key: "2026-08-22-event-vorlagen",
    date: "2026-08-22",
    title: "Event-Vorlagen",
    tags: ["Events", "Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Wiederkehrende Events lassen sich ab sofort als Vorlage speichern:
          unter{" "}
          <Link
            href="/app/events/templates"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Events &gt; Vorlagen
          </Link>{" "}
          legst du eine Vorlage mit Titel, Kurzbeschreibung, Titelbild,
          Sichtbarkeit, kompletter Aufstellung und komplettem Briefing an.
        </p>

        <p>
          Beim Erstellen eines Events wählst du die Vorlage oben im Dialog aus
          &ndash; oder klickst in der Vorlagenübersicht auf
          &ldquo;Verwenden&rdquo;. Alle Felder bleiben danach änderbar; die
          übernommene Aufstellung startet unbesetzt und unveröffentlicht.
        </p>

        <p>
          Vorlagen gehören zunächst nur dir. Mit der Berechtigung
          &ldquo;Event-Vorlagen teilen&rdquo; kannst du sie für Rollen freigeben
          &ndash; entweder zum Verwenden oder zum gemeinsamen Bearbeiten &ndash;
          und den Besitz an andere Citizen übertragen.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-21-karrierebaeume-verwalten",
    date: "2026-08-21",
    title: "Karrierebäume verwalten",
    tags: ["Karriere", "Änderung"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Karrierebäume lassen sich ab sofort unter{" "}
          <Link
            href="/app/career/settings"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Karriere &gt; Einstellungen
          </Link>{" "}
          anlegen, duplizieren, umbenennen, sortieren und löschen &ndash; ohne
          Umweg über die Datenbank.
        </p>

        <p>
          Die Berechtigungen für einzelne Karrierebäume werden ebenfalls dort
          vergeben und nicht mehr unter{" "}
          <Link
            href="/app/roles"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            IAM &gt; Rollen
          </Link>
          . Dort gibt es dafür nur noch die neue übergreifende Berechtigung
          &ldquo;Karrierebäume verwalten&rdquo;.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-20-app-favoriten",
    date: "2026-08-20",
    title: "App-Favoriten",
    tags: ["Apps", "Neu"],
    isTracked: true,
    body: () => (
      <p>
        Jede App lässt sich ab sofort über den Stern als Favorit speichern
        &ndash; entweder in der Übersicht unter{" "}
        <Link
          href="/app/apps"
          className="text-interaction-500 hover:underline focus-visible:underline"
        >
          Apps
        </Link>{" "}
        oder direkt im Apps-Menü der Kopfleiste. Favoriten erscheinen dort in
        einem eigenen Abschnitt ganz oben.
      </p>
    ),
  },

  {
    key: "2026-08-19-eingebettete-apps-authentifizierung",
    date: "2026-08-19",
    title: "Authentifizierung für Iframes von externen Apps",
    tags: ["Neu", "Apps"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Unter{" "}
          <Link
            href="/app/apps"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Apps
          </Link>{" "}
          als Iframe eingebettete externe Apps können ab sofort den SAM-Benutzer
          authentifizieren und damit ihrerseits eine Zugriffsbeschränkung
          implementieren.
        </p>

        <p>
          Mehr Informationen dazu findest du im{" "}
          <Link
            href="/app/wiki"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Wiki
          </Link>{" "}
          auf der Seite &ldquo;Support &gt; SAM &gt; Mithilfe&rdquo;
        </p>
      </>
    ),
  },

  {
    key: "2026-08-18-uploads",
    date: "2026-08-18",
    title: "Eigene Uploads einsehen",
    tags: ["Neu"],
    isTracked: false,
    body: () => (
      <p>
        Die neue App{" "}
        <Link
          href="/app/uploads"
          className="text-interaction-500 hover:underline focus-visible:underline"
        >
          Uploads
        </Link>{" "}
        listet alle Dateien auf, die du irgendwo im SAM hochgeladen hast &ndash;
        Rollenbilder, Herstellerbilder, Event-Titelbilder sowie Wiki-Icons,
        -Bilder und -Anhänge. Jeder Eintrag verlinkt die Stelle, an der die
        Datei eingebunden ist; Dateien, die nirgendwo mehr verwendet werden,
        sind als &bdquo;Unbenutzt&ldquo; markiert und werden bei der nächtlichen
        Bereinigung gelöscht.
      </p>
    ),
  },

  {
    key: "2026-08-17-sitzungen",
    date: "2026-08-17",
    title: "Angemeldete Geräte einsehen und abmelden",
    tags: ["Neu"],
    body: () => (
      <p>
        Unter{" "}
        <Link
          href="/app/account/sessions"
          className="text-interaction-500 hover:underline focus-visible:underline"
        >
          Account &rarr; Sitzungen
        </Link>{" "}
        sind ab sofort alle eigenen Anmeldungen aufgelistet &ndash; mit Browser,
        Anmeldedatum und Ablaufdatum. Wer ein Gerät nicht mehr nutzt oder nicht
        wiedererkennt, meldet es dort ab.
      </p>
    ),
  },

  {
    key: "2026-08-16-app-events",
    date: "2026-08-16",
    title: "Events direkt im SAM erstellen",
    tags: ["Events", "Neu"],
    isTracked: true,
    requiresAuth: { resource: "event", action: "read" },
    body: () => (
      <>
        <p>
          Events müssen nicht mehr über Discord angelegt werden: Mit der neuen
          Berechtigung &bdquo;Events erstellen&ldquo; lassen sie sich direkt im
          SAM anlegen &ndash; über den Button auf der Eventliste oder das
          &bdquo;Neu&ldquo;-Menü in der Kopfleiste. Die Sichtbarkeit kann
          optional auf ausgewählte Rollen eingeschränkt werden.
        </p>

        <Link href={image20260816CreateModal.src}>
          <ChangelogImage src={image20260816CreateModal} alt="" />
        </Link>

        <p>
          Bei SAM-Events meldet man sich direkt auf der Übersichtsseite an
          &ndash; optional mit einem Kommentar, sichtbar für alle Teilnehmer.
          Die neue Kachel &bdquo;Meine Teilnahme&ldquo; zeigt den eigenen
          Anmeldestatus und die eigenen Posten aus der Aufstellung.
        </p>

        <Link href={image20260816PersonalBriefing.src}>
          <ChangelogImage src={image20260816PersonalBriefing} alt="" />
        </Link>

        <p>
          Aufstellung, Briefing, Flotte und Manager funktionieren wie gewohnt;
          zusätzlich zeigt der neue Reiter &bdquo;Aktivität&ldquo;, was sich am
          Event getan hat, und über &bdquo;Einstellungen&ldquo; bearbeiten
          Organisatoren ihr Event oder sagen es ab.
        </p>

        <Link href={image20260816Activity.src}>
          <ChangelogImage src={image20260816Activity} alt="" />
        </Link>

        <Link href={image20260816Settings.src}>
          <ChangelogImage src={image20260816Settings} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2026-08-15-wiki-umflossene-bilder",
    date: "2026-08-15",
    title: "Vom Text umflossene Bilder",
    tags: ["Neu", "Wiki"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Bilder im Wiki können jetzt links oder rechts vom Text umflossen
          werden. Die beiden neuen Schaltflächen im Menü eines Bildes
          verschieben es in den benachbarten Textblock &ndash; dort richtet es
          sich an dessen Rändern aus und bleibt auch dann am Text verankert,
          wenn der Textblock verschoben oder schmaler gezogen wird.
        </p>

        <p>
          Umflossene Bilder lassen sich weiterhin frei in der Breite ziehen,
          maximal bis zur aktuellen Breite ihres Textblocks. Über das Menü lässt
          sich die Seite wechseln oder das Bild wieder als eigenständiger Block
          herauslösen.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-15-browser-benachrichtigungen-standardmaessig-aktiv",
    date: "2026-08-15",
    title: "Browser-Benachrichtigungen standardmäßig aktiv",
    tags: ["Änderung"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Wer Browser-Benachrichtigungen genehmigt hat, erhält ab sofort
          standardmäßig alle Benachrichtigungsarten &ndash; auch solche, die in
          Zukunft hinzukommen. Einzelne Arten lassen sich in den{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Einstellungen
          </Link>{" "}
          gezielt deaktivieren. Wer bisher eine eigene Auswahl getroffen hatte,
          behält diese unverändert.
        </p>

        <p>
          Neu ist außerdem die Möglichkeit, Browser-Benachrichtigungen
          vollständig zu deaktivieren. Dabei werden alle angemeldeten Geräte
          abgemeldet.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-09-wiki-erwaehnungen",
    date: "2026-08-09",
    title: "Benachrichtigung bei Erwähnung",
    tags: ["Neu", "Wiki", "Events"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Wer auf einer Wiki-Seite oder in einem Event-Briefing per @-Erwähnung
          verlinkt wird, bekommt dazu jetzt eine Benachrichtigung &ndash;
          vorausgesetzt, die Person kann die Seite auch lesen.
        </p>

        <p>
          Browser-Benachrichtigungen dafür lassen sich in den{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Einstellungen
          </Link>{" "}
          aktivieren.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-09-benachrichtigungszentrale",
    date: "2026-08-09",
    title: "Benachrichtigungszentrale",
    tags: ["Neu"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Die Glocke in der oberen Leiste öffnet jetzt die neue
          Benachrichtigungszentrale: Alle Benachrichtigungen landen dort
          zusätzlich zu den Browser-Benachrichtigungen. Neue Benachrichtigungen
          erscheinen in Echtzeit.
        </p>

        <p>
          Welche Benachrichtigungen es gibt, zeigt weiterhin die Übersicht in
          den{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:underline focus-visible:underline"
          >
            Einstellungen
          </Link>
          .
        </p>
      </>
    ),
  },
  {
    key: "2026-08-08-wiki-kopieren-und-einfuegen",
    date: "2026-08-08",
    title: "Seiten kopieren und einfügen",
    tags: ["Neu", "Wiki", "Events"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Wiki-Seiten lassen sich jetzt kopieren. Der neue Kopieren-Button auf
          der Seite legt sie in die Zwischenablage. Eingefügt wird über
          &bdquo;Neue Seite&ldquo; oder das Plus im Inhaltsverzeichnis: Dies ist
          auch zwischen Wiki und Events möglich.
        </p>

        <p>
          Beim Erstellen einer neuen Seite kann ihr Inhalt außerdem direkt von
          einer bestehenden Seite übernommen werden (&bdquo;Inhalt kopieren
          von&ldquo;). Kopien übernehmen die Berechtigungen ihres neuen Orts.
          Der bisherige Duplizieren-Button wurde entfernt.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-08-event-briefing",
    date: "2026-08-08",
    title: "Briefing",
    tags: ["Neu", "Events", "Wiki"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Jedes neu angelegte Event bekommt einen eigenen
          &bdquo;Briefing&ldquo;-Tab: ein Wiki nur für dieses Event. Der
          Organisator und die Event-Manager befüllen es und legen pro Seite
          fest, wer lesen und bearbeiten darf – nur die Manager, die Teilnehmer,
          eine Gruppe der Aufstellung oder alle. Sobald die Startseite für mehr
          als die Manager freigegeben wird, erscheint der Tab für die neue
          Zielgruppe und sie bekommt einmalig eine Benachrichtigung.
        </p>

        <p>
          Im Briefing stecken die bekannten Wiki-Funktionen: gemeinsames
          Bearbeiten, Unterseiten, Suche, Tags, Favoriten, Bilder und
          Dateianhänge. Nach dem Ende des Events wird das Briefing wie das
          restliche Event eingefroren und bleibt lesbar. In den
          Event-Übersichten führt ein Briefing-Button direkt hinein.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-05-wiki-kleiner-text",
    date: "2026-08-05",
    title: "Kleiner Text",
    tags: ["Neu", "Wiki"],
    isTracked: false,
    body: () => (
      <p>
        Im Wiki-Editor gibt es jetzt die Formatierung &bdquo;Kleiner Text&ldquo;
        – für Bildunterschriften, Randbemerkungen und Kleingedrucktes. Sie
        funktioniert wie Fett oder Kursiv: Text markieren, im Menü auf das
        Symbol klicken. Und weil sie eine Formatierung ist, lässt sie sich
        überall einsetzen, wo Text steht – auch in Überschriften, Listen und
        Tabellen.
      </p>
    ),
  },

  {
    key: "2026-08-05-wiki-seite-auf-dem-dashboard",
    date: "2026-08-05",
    title: "Wiki-Seite auf dem Dashboard",
    tags: ["Neu", "Dashboard", "Wiki"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Das{" "}
          <Link
            href="/app/dashboard"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Dashboard
          </Link>{" "}
          zeigt jetzt unter den Events den Inhalt einer Wiki-Seite – etwa für
          Ankündigungen oder die wichtigsten Infos der Woche. Längere Seiten
          lassen sich direkt im Kasten scrollen, darunter führt ein Link auf die
          ganze Seite im Wiki.
        </p>

        <p>
          Welche Seite das ist, legen die Wiki-Verwalter in den
          Wiki-Einstellungen fest. Wie überall im Wiki gilt: Angezeigt wird sie
          nur denen, die sie auch lesen dürfen.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-05-wiki-featured-seiten",
    date: "2026-08-05",
    title: "Featured Seiten",
    tags: ["Neu", "Wiki"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Die{" "}
          <Link
            href="/app/wiki"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Wiki-Startseite
          </Link>{" "}
          zeigt jetzt ganz oben einen Bereich mit Featured Seiten – als Kacheln
          mit Symbol, Titel und Datum der letzten Änderung. So sind die
          wichtigsten Seiten wie Handbuch oder Onboarding sofort erreichbar,
          statt im Inhaltsverzeichnis gesucht werden zu müssen.
        </p>

        <p>
          Welche Seiten das sind und in welcher Reihenfolge sie erscheinen,
          legen die Wiki-Verwalter in den Wiki-Einstellungen fest. Wie überall
          im Wiki gilt: Angezeigt wird eine Seite nur denen, die sie auch lesen
          dürfen.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-04-wiki-inhaltsverzeichnis-einklappen",
    date: "2026-08-04",
    title: "Inhaltsverzeichnis einklappen",
    tags: ["Neu", "Wiki"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Das Inhaltsverzeichnis in der Wiki-Seitenleiste lässt sich jetzt
          einklappen: Jede Seite mit Unterseiten hat davor einen Pfeil, der ihre
          Unterseiten ein- und ausblendet. Zu Beginn ist alles eingeklappt, so
          dass nur die obersten Seiten zu sehen sind. Über der Liste klappt ein
          Knopf das gesamte Verzeichnis auf einen Schlag auf oder zu.
        </p>

        <p>
          Öffnest du eine Seite, klappt der Weg dorthin automatisch auf – und
          hat sie selbst Unterseiten, werden diese gleich mit angezeigt. Welche
          Seiten aufgeklappt sind, merkt sich der Browser bis zum nächsten
          Besuch.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-02-wiki-blockbreite",
    date: "2026-08-02",
    title: "Blockbreite",
    tags: ["Neu", "Wiki"],
    isTracked: false,
    body: () => (
      <p>
        Alle Blöcke im Wiki-Editor – Absätze, Überschriften, Listen, Tabellen,
        Code-Blöcke, aufklappbare Bereiche und mehr – lassen sich jetzt wie
        Bilder an den Seiten in der Breite ziehen. Im Menü jedes Blocks gibt es
        dafür drei Voreinstellungen (Schmal, Breit, Volle Breite). Seiten werden
        dadurch zur zentrierten Lesespalte: Blöcke starten in
        &bdquo;Schmal&ldquo;, platzhungrige Elemente wie Tabellen, Code-Blöcke,
        Embeds, Raster und Trennlinien in &bdquo;Breit&ldquo;; jeder Block lässt
        sich außerdem links, mittig oder rechts positionieren.
      </p>
    ),
  },

  {
    key: "2026-08-02-wiki-upload-berechtigungen",
    date: "2026-08-02",
    title: "Upload-Berechtigungen",
    tags: ["Änderung", "Wiki"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Bilder und Dateianhänge können ab jetzt standardmäßig nur noch
          Verwalter einer Wiki-Seite hochladen. Im Berechtigungen-Dialog gibt es
          dafür den neuen Abschnitt &bdquo;Hochladen&ldquo;: Dort lässt sich pro
          Seite – getrennt für Bilder und Dateianhänge – freischalten, dass auch
          alle mit Bearbeiten-Berechtigung hochladen dürfen. Wie die übrigen
          Berechtigungen erben Unterseiten die Einstellung, solange sie keine
          eigene haben.
        </p>

        <p>Das Seiten-Icon können ebenfalls nur noch Verwalter ändern.</p>
      </>
    ),
  },

  {
    key: "2026-08-02-wiki-verbundene-nutzer",
    date: "2026-08-02",
    title: "Verbundene Nutzer",
    tags: ["Änderung", "Wiki"],
    isTracked: false,
    body: () => (
      <p>
        Die Liste der verbundenen Nutzer im Editor – der grüne Punkt in der
        Werkzeugleiste – trennt jetzt zwischen denen, die die Seite bearbeiten
        können, und denen, die nur mitlesen.
      </p>
    ),
  },

  {
    key: "2026-08-02-wiki-rollenmitglieder",
    date: "2026-08-02",
    title: "Rollenmitglieder",
    tags: ["Neu", "Wiki"],
    isTracked: false,
    body: () => (
      <>
        <p>
          Wiki-Seiten können jetzt einen Block &bdquo;Rollenmitglieder&ldquo;
          enthalten: Du wählst eine Rolle aus und der Block listet alle Citizens
          auf, denen diese Rolle zugewiesen ist. Bei Rollen mit Leveln
          erscheinen nur die Citizens, die das höchste Level erreicht haben.
        </p>

        <p>
          Die Liste wird bei jedem Aufruf neu ermittelt – wer eine Rolle nicht
          sehen darf, sieht auch ihre Mitglieder nicht. Eingefügt wird der Block
          über das Plus am Seitenrand oder mit <code>/</code> im Editor; die
          Rolle wählst du anschließend über das Zahnrad im Block-Menü.
        </p>
      </>
    ),
  },

  {
    key: "2026-08-02-wiki-schiffe",
    date: "2026-08-02",
    title: "Schiffe verlinken",
    tags: ["Neu", "Wiki"],
    isTracked: false,
    body: () => (
      <p>
        Im Wiki lassen sich jetzt Schiffe aus der Flotte verlinken: Der Eintrag
        „Schiff“ im Slash-Menü und im Plus-Menü am Seitenrand öffnet eine Suche
        über alle Schiffe und Hersteller. Der eingefügte Link zeigt den
        Schiffsnamen samt Hersteller-Logo und führt direkt zur Schiffsseite –
        eingefügte Schiff-URLs werden automatisch zu solchen Links.
      </p>
    ),
  },

  {
    key: "2026-08-02-wiki-suche-tags",
    date: "2026-08-02",
    title: "Tags in der Suche",
    tags: ["Neu", "Wiki"],
    isTracked: true,
    body: () => (
      <p>
        Die Wiki-Suche berücksichtigt jetzt auch Tags: Seiten, deren Tags zum
        Suchbegriff passen, erscheinen in den Ergebnissen und zeigen die
        passenden Tags an. Zusätzlich tauchen passende Tags selbst als Ergebnis
        auf und führen direkt zur Übersicht aller Seiten mit diesem Tag.
      </p>
    ),
  },

  {
    key: "2026-08-02-wiki-dateianhaenge",
    date: "2026-08-02",
    title: "Dateianhänge melden",
    tags: ["Neu", "Wiki"],
    isTracked: true,
    body: () => (
      <p>
        Dateianhänge im Wiki zeigen jetzt ein Download-Icon und können — wie
        Seiten — über das Flaggen-Symbol neben dem Anhang direkt den
        Wiki-Administratoren gemeldet werden.
      </p>
    ),
  },

  {
    key: "2026-08-01-wiki",
    date: "2026-08-01",
    title: "Neue App: Wiki",
    tags: ["Neu", "Wiki"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Mit dem{" "}
          <Link
            href="/app/wiki"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Wiki
          </Link>{" "}
          gibt es jetzt einen Ort für das gesammelte Wissen der Organisation.
          Seiten können von mehreren Personen gleichzeitig bearbeitet werden –
          Änderungen werden live gespeichert und sind sofort für alle sichtbar.
        </p>

        <Link href={image20260801WikiPage.src}>
          <ChangelogImage src={image20260801WikiPage} alt="" />
        </Link>

        <p>
          Der Editor kann neben Text unter anderem Tabellen, Callouts,
          mehrspaltige Raster, Aufgabenlisten, Bilder, Dateianhänge und
          Einbettungen wie YouTube-Videos. Neue Blöcke fügst du über die
          Toolbar, über das Plus am Seitenrand oder direkt beim Schreiben mit{" "}
          <code>/</code> ein.
        </p>

        <Link href={image20260801WikiEditor.src}>
          <ChangelogImage src={image20260801WikiEditor} alt="" />
        </Link>

        <p>
          Seiten sind hierarchisch organisiert und lassen sich mit Favoriten und
          Tags strukturieren. Die Volltextsuche durchsucht alle für dich
          sichtbaren Seiten. Wer eine Seite sehen, bearbeiten oder verwalten
          darf, wird pro Seite festgelegt – Unterseiten übernehmen die
          Einstellungen automatisch.
        </p>

        <Link href={image20260801WikiSearch.src}>
          <ChangelogImage src={image20260801WikiSearch} alt="" />
        </Link>

        <p>
          Die Hilfe-App wurde durch das Wiki abgelöst – ihre Inhalte findest du
          ab sofort dort.
        </p>

        <p className="text-sm text-neutral-500">
          Die Screenshots zeigen Beispielinhalte.
        </p>
      </>
    ),
  },

  {
    key: "2026-07-31-posten-kopieren-und-einfuegen",
    date: "2026-07-31",
    title: "Posten kopieren und einfügen",
    tags: ["Neu", "Events"],
    isTracked: true,
    body: () => (
      <>
        <p>
          In der Aufstellung eines Events gibt es bei jedem Posten drei neue
          Schaltflächen: Duplizieren, Kopieren und Einfügen. Damit lassen sich
          einzelne Posten und ganze Gruppen inkl. ihrer untergeordneten Posten
          wiederverwenden, anstatt sie erneut anzulegen.
        </p>

        <Link href={image20260731LineupPositionActions.src}>
          <ChangelogImage src={image20260731LineupPositionActions} alt="" />
        </Link>

        <p>
          Duplizieren legt die Kopie direkt unter dem Original ab. Kopieren legt
          den Posten in eine Zwischenablage, die auch beim Wechsel in ein
          anderes Event erhalten bleibt. Von dort kann er entweder hinter einem
          Posten oder in eine Gruppe eingefügt werden.
        </p>

        <Link href={image20260731LineupPastePopover.src}>
          <ChangelogImage src={image20260731LineupPastePopover} alt="" />
        </Link>

        <p>
          Zugewiesene Citizen und Bewerbungen werden nicht mitkopiert. Eine
          Kopie startet also immer unbesetzt.
        </p>
      </>
    ),
  },

  {
    key: "2026-06-07-autostart-log-analyzer",
    date: "2026-06-07",
    title: "Autostart vom Log Analyzer",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Für den{" "}
          <Link
            href="/app/tools/log-analyzer"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Log Analyzer
          </Link>{" "}
          gibt es nun eine Autostart-Funktion. Wenn diese aktiviert ist, wird
          der Log Analyzer automatisch gestartet, wenn die App geöffnet wird
          (bspw. über einen Browser-Lesezeichen).
        </p>

        <p>
          Als Ordner für die Star Citizen Installation wird der zuletzt
          verwendete Ordner verwendet.
        </p>
      </>
    ),
  },

  {
    key: "2026-05-26-neueste-tasks-auf-dem-dashboard",
    date: "2026-05-26",
    title: "Neueste Tasks auf dem Dashboard",
    tags: ["Neu", "Tasks"],
    body: () => (
      <p>
        Auf dem Dashboard werden nun die 5 neuesten Tasks der letzten Woche
        angezeigt, die von Anderen erstellt wurden und für dich sichtbar sind.
        So findest du schneller Tasks, die du übernehmen kannst.
      </p>
    ),
  },

  {
    key: "2026-05-25-hervorhebung-neuer-changelog-einträge",
    date: "2026-05-25",
    title: "Hervorhebung neuer Changelog-Einträge",
    tags: ["Neu", "Changelog"],
    isTracked: true,
    body: () => (
      <p>
        Es gibt nun eine Hervorhebung wenn es im Changelog neue Einträge gibt.
      </p>
    ),
  },

  {
    key: "2026-05-25-log-analyzer-refreshed",
    date: "2026-05-25",
    title: "Log Analyzer refreshed",
    tags: ["Änderung", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <>
        <p>
          Für den Log Analyzer wurde überarbeitet, wie die Logs ausgewertet
          werden. Dies ermöglicht ein einfacheres und schnelleres Hinzufügen von
          neuen Log-Einträgen.
        </p>

        <p>
          Zudem wurde die Darstellung an das neue Standard-Tabellen-Layout
          angepasst.
        </p>
      </>
    ),
  },

  {
    key: "2026-05-25-blueprint-freischaltungen",
    date: "2026-05-25",
    title: "Blueprint-Freischaltungen",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <p>
        Im Log Analyzer wird nun angezeigt, wenn ein Blueprint freigeschaltet
        wird.
      </p>
    ),
  },

  {
    key: "2026-05-25-contract-angenommen",
    date: "2026-05-25",
    title: "Contract angenommen",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <p>
        Im Log Analyzer wird nun angezeigt, wenn ein Contract angenommen wird.
      </p>
    ),
  },

  {
    key: "2026-05-25-contract-abgeschlossen",
    date: "2026-05-25",
    title: "Contract abgeschlossen",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <p>
        Im Log Analyzer wird nun angezeigt, wenn ein Contract abgeschlossen
        wird.
      </p>
    ),
  },

  {
    key: "2026-05-25-contract-fehlgeschlagen",
    date: "2026-05-25",
    title: "Contract fehlgeschlagen",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <p>
        Im Log Analyzer wird nun angezeigt, wenn ein Contract fehlgeschlagen
        wird.
      </p>
    ),
  },

  {
    key: "2026-05-25-verbindung-getrennt",
    date: "2026-05-25",
    title: "Verbindung getrennt",
    tags: ["Neu", "Log Analyzer"],
    isTracked: true,
    body: () => (
      <p>
        Im Log Analyzer wird nun angezeigt, wenn die Verbindung getrennt wird.
      </p>
    ),
  },

  {
    key: "2026-05-21-neue-timezones-app",
    date: "2026-05-21",
    title: "Neue Timezones App",
    tags: ["Neu", "Timezones"],
    body: () => (
      <>
        <p>
          Unter{" "}
          <Link
            href="/app/timezones"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Timezones
          </Link>{" "}
          gibt es eine neue App, die dir bei der Umrechnung von Zeiten zwischen
          verschiedenen Zeitzonen hilft. Das ist besonders nützlich, um
          Ankündigungen von CIG in der eigenen Zeitzone zu verstehen.
        </p>

        <Link href={image20260521Timezones.src}>
          <ChangelogImage src={image20260521Timezones} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2026-05-16-suchen-filter",
    date: "2026-05-16",
    title: "Suchen-Filter",
    tags: ["Neu"],
    body: () => (
      <p>
        Die Filter von diversen Apps (bspw. Flotte) wurde um eine Suche
        erweitert.
      </p>
    ),
  },

  {
    key: "2026-05-16-suchen-filter-flotte",
    date: "2026-05-16",
    title: "Suchen-Filter",
    tags: ["Neu", "Flotte"],
    body: () => (
      <p>
        Die Filter der Flotten- und Schiffstabellen wurden um einen Filter für
        Hersteller erweitert.
      </p>
    ),
  },

  {
    key: "2026-05-16-changelog-jahr",
    date: "2026-05-16",
    title: "Changelog - Jahr",
    tags: ["Neu", "Changelog"],
    body: () => <p>Der Changelog ist nun nach Jahr aufgeteilt.</p>,
  },

  {
    key: "2026-05-15-flotte-schiffe-löschen",
    date: "2026-05-15",
    title: "Flotte - Schiffe löschen",
    tags: ["Neu", "Flotte"],
    body: () => (
      <>
        <p>
          Gelöschte Schiffe werden nicht mehr endgültig aus der Datenbank
          entfernt, sondern nur als gelöscht markiert. Sie können auf der Seite
          &ldquo;Meine Schiffe&rdquo; über den Filter &ldquo;Gelöscht&rdquo;
          wieder angezeigt und berücksichtigt werden.
        </p>

        <p>
          Zusätzlich werden nun alle Änderungen an Schiffen mit Zeitstempeln und
          dem verantwortlichen Benutzer protokolliert (&ldquo;erstellt
          am&rdquo;, &ldquo;erstellt von&rdquo;, &ldquo;aktualisiert am&rdquo;,
          &ldquo;aktualisiert von&rdquo;, &ldquo;gelöscht am&rdquo;,
          &ldquo;gelöscht von&rdquo;).
        </p>
      </>
    ),
  },

  {
    key: "2026-05-15-flotte-detailseiten",
    date: "2026-05-15",
    title: "Flotte - Detailseiten",
    tags: ["Neu", "Flotte"],
    body: () => (
      <>
        <p>
          Es gibt nun eine Detailseite für jedes Schiff. Die Seite zeigt den
          Namen, die Serien- und Herstellerzuordnung, Tags, den
          Flight-ready-Status, externe Links zu anderen Diensten.
        </p>

        <p>
          Der Zugriff ist für Benutzer mit der Berechtigung &ldquo;Schiffe
          verwalten&rdquo; oder &ldquo;Org-Flotte lesen&rdquo; möglich.
        </p>
      </>
    ),
  },

  {
    key: "2026-05-15-flotte-änderungen",
    date: "2026-05-15",
    title: "Flotte - Änderungen",
    tags: ["Neu", "Flotte"],
    body: () => (
      <>
        <p>
          Eine neue Seite &ldquo;Änderungen&rdquo; zeigt alle Erstellungen und
          Löschungen von Schiffen in einer tabellarischen Übersicht. Die
          Änderungen können nach Variant, Eigentümer, Akteur und Typ gefiltert
          werden.
        </p>

        <p>
          Der Zugriff erfordert die Berechtigung &ldquo;Andere Schiffe
          lesen&rdquo;.
        </p>
      </>
    ),
  },

  {
    key: "2026-05-14-rolle-beschreibungsfeld",
    date: "2026-05-14",
    title: "Rollen - Beschreibungsfeld",
    tags: ["Neu", "IAM"],
    body: () => (
      <p>
        Rollen können nun eine Beschreibung erhalten. Die Beschreibung wird in
        der Rollenübersicht und im Rollen-Badge angezeigt.
      </p>
    ),
  },

  {
    key: "2026-05-12-org-flotte-alle-varianten-anzeigen",
    date: "2026-05-12",
    title: "Org-Flotte - Alle Varianten anzeigen",
    tags: ["Änderung", "Flotte"],
    body: () => (
      <p>
        Die Org-Flotte zeigt nun alle verfügbaren Varianten an, auch wenn kein
        Org-Mitglied eine besitzt. Diese Varianten werden mit 0 in der
        &ldquo;Anzahl&rdquo;-Spalte dargestellt.
      </p>
    ),
  },

  {
    key: "2026-05-12-meine-schiffe-neues-layout",
    date: "2026-05-12",
    title: "Meine Schiffe - Neues Layout",
    tags: ["Änderung", "Flotte"],
    body: () => (
      <p>
        Die Übersicht &ldquo;Meine Schiffe&rdquo; wurde neu gestaltet und
        entspricht nun dem Layout der anderen Apps wie Events und Tasks.
      </p>
    ),
  },

  {
    key: "2026-05-11-rolle-neues-layout",
    date: "2026-05-11",
    title: "Rollen - Neues Layout",
    tags: ["Änderung", "IAM"],
    body: () => (
      <p>
        Die Übersicht der Rollen wurde neu gestaltet und entspricht nun dem
        Layout der anderen Apps wie Events und Tasks.
      </p>
    ),
  },

  {
    key: "2026-05-11-benutzer-neues-layout",
    date: "2026-05-11",
    title: "Benutzer - Neues Layout",
    tags: ["Änderung", "IAM"],
    body: () => (
      <p>
        Die Übersicht der Benutzer wurde neu gestaltet und entspricht nun dem
        Layout der anderen Apps wie Events und Tasks.
      </p>
    ),
  },

  {
    key: "2026-05-10-levelbare-rolle",
    date: "2026-05-10",
    title: "Levelbare Rollen",
    tags: ["Neu", "Rollen", "Karriere"],
    body: () => (
      <>
        <p>
          Eine Rolle kann nun levelbar geschaltet werden. Levelbare Rollen haben
          ein maximales Level. Erst wenn dieses Level erreicht ist, gilt diese
          Rolle als freigeschaltet für den jeweiligen Citizen. Erst ab diesem
          Moment greifen Berechtigungen und die Rolle erscheint visuell (z.B. in
          Karriere) als aktiv.
        </p>

        <p>
          Die Level können von Citizen mit der Berechtigung Rollen zu vergeben
          und nehmen angepasst werden.
        </p>

        <div className="grid grid-cols-2 grid-rows-[128px_128px] gap-2">
          <Link href={image20260510CitizenPopover.src}>
            <ChangelogImage
              src={image20260510CitizenPopover}
              alt=""
              className="max-h-full object-contain object-left"
              width={ChangelogImageWidth.HalfColumn}
            />
          </Link>

          <Link href={image20260510ProfileTile.src}>
            <ChangelogImage
              src={image20260510ProfileTile}
              alt=""
              className="max-h-full object-contain object-left"
              width={ChangelogImageWidth.HalfColumn}
            />
          </Link>

          <Link href={image20260510Career.src}>
            <ChangelogImage
              src={image20260510Career}
              alt=""
              className="max-h-full object-contain object-left"
              width={ChangelogImageWidth.HalfColumn}
            />
          </Link>

          <Link href={image20260510OverviewTab.src}>
            <ChangelogImage
              src={image20260510OverviewTab}
              alt=""
              className="max-h-full object-contain object-left"
              width={ChangelogImageWidth.HalfColumn}
            />
          </Link>
        </div>
      </>
    ),
  },

  {
    key: "2026-05-10-flotte-neues-layout",
    date: "2026-05-10",
    title: "Flotte - Neues Layout",
    tags: ["Änderung", "Flotte"],
    body: () => (
      <p>
        Die Übersicht der Organisationsflotte wurde neu gestaltet und entspricht
        nun dem Layout der anderen Apps wie Events und Tasks.
      </p>
    ),
  },

  {
    key: "2026-05-06-automatische-rolle-zuweisung",
    date: "2026-05-06",
    title: "Automatische Rollen-Zuweisung",
    tags: ["Neu", "Rollen"],
    body: () => (
      <>
        <p>
          Einer Rolle kann nun eine automatische Zuweisung nach einer bestimmten
          Anzahl an Tagen der Inaktivität konfiguriert werden. Citizen, die sich
          innerhalb dieses Zeitraums nicht angemeldet haben, erhalten die Rolle
          automatisch.
        </p>

        <p>
          Hierüber kann bspw. die &ldquo;Gesperrt&rdquo;-Rolle automatisch an
          inaktive Member zugewiesen werden, um deren Login-Berechtigung zu
          entziehen.
        </p>
      </>
    ),
  },

  {
    key: "2026-05-06-benachrichtigung-wenn-event-bald-beginnt",
    date: "2026-05-06",
    title: "Benachrichtigung wenn Event bald beginnt",
    tags: ["Neu", "Benachrichtigungen"],
    body: () => (
      <>
        <p>
          Du kannst nun 15 Minuten vor Beginn eines Events benachrichtigt
          werden, wenn du Teilnehmer bist.
        </p>

        <p>
          Die neue Benachrichtigung kann aktiviert werden unter:{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Account &gt; Benachrichtigungen
          </Link>
        </p>
      </>
    ),
  },

  {
    key: "2026-05-06-system-protokoll-für-automatische-rolle-änderungen",
    date: "2026-05-06",
    title: "System-Protokoll für automatische Rollen-Änderungen",
    tags: ["Neu", "System Log"],
    requiresAuth: { resource: "systemLog", action: "read" },
    body: () => (
      <p>
        Automatische Rollen-Zuweisungen und -Entfernungen werden nun im
        System-Protokoll protokolliert. Dies ermöglicht eine bessere
        Nachverfolgung der Änderungen.
      </p>
    ),
  },

  {
    key: "2026-05-06-formatierung-von-posten-in-der-aufstellung",
    date: "2026-05-06",
    title: "Formatierung von Posten in der Aufstellung",
    tags: ["Neu", "Events"],
    body: () => (
      <p>
        Posten in der Event-Aufstellung können nun individuell formatiert
        werden. Bei der Bearbeitung eines Posten lassen sich die Schriftgröße
        (Normal und Groß), die Hintergrundfarbe und die Textfarbe konfigurieren.
      </p>
    ),
  },

  {
    key: "2026-05-05-strafpunkte-neues-layout",
    date: "2026-05-05",
    title: "Strafpunkte - Neues Layout",
    tags: ["Änderung", "Strafpunkte"],
    body: () => (
      <>
        <p>
          Die Strafpunkte-Übersicht wurde neu gestaltet und entspricht nun dem
          Layout der anderen Apps wie Events und Tasks. Die Einträge werden nun
          als flache Liste mit Pagination angezeigt (50 pro Seite).
        </p>

        <p>
          Ein neuer Filter ermöglicht es, abgelaufene Strafpunkte ein- oder
          auszublenden. Der Filter ist auch auf der Detailseite pro Citizen
          verfügbar.
        </p>
      </>
    ),
  },

  {
    key: "2026-05-05-pagination-für-silc-transaktionen",
    date: "2026-05-05",
    title: "Pagination für SILC-Transaktionen",
    tags: ["Neu", "SILC"],
    body: () => (
      <p>
        Die SILC-Transaktionen werden nun paginiert angezeigt (100 pro Seite).
        Dies verbessert die performance bei vielen Transaktionen.
      </p>
    ),
  },

  {
    key: "2026-05-05-silc-benachrichtigung-bei-gehalt-und-task-erledigung",
    date: "2026-05-05",
    title: "SILC-Benachrichtigung bei Gehalt und Task-Erledigung",
    tags: ["Neu", "SILC", "Benachrichtigungen"],
    body: () => (
      <p>
        Du wirst nun auch benachrichtigt, wenn du SILC durch dein Gehalt
        erhältst oder wenn du einen Task mit SILC-Belohnung erfüllst.
      </p>
    ),
  },

  {
    key: "2026-03-24-system-log",
    date: "2026-03-24",
    title: "System Log",
    tags: ["Neu", "Apps"],
    requiresAuth: { resource: "systemLog", action: "read" },
    body: () => (
      <>
        <p>
          Es gibt eine neue App &ldquo;System Log&rdquo; welche eine Auflistung
          aller Ereignisse im SAM anzeigt. Die Logs werden mit der Zeit
          detaillierter und besser.
        </p>

        <p>
          Es gibt eine neue Berechtigung unter &ldquo;Sonstiges&rdquo; um den
          Zugriff auf das System Log zu limitieren. Benutzer mit dieser
          Berechtigung können vertrauliche Informationen und personenbezogene
          Daten einsehen.
        </p>
      </>
    ),
  },

  {
    key: "2026-03-01-tooltip-für-citizen",
    date: "2026-03-01",
    title: "Tooltip für Citizen",
    tags: ["Neu", "Citizen"],
    body: () => (
      <>
        <p>
          Citizen haben nun ein Tooltip in welchem die wichtigsten Details zum
          jeweiligen Citizen angezeigt werden. Von hier aus können direkt die
          Rollen des Citizens eingesehen und bearbeitet werden.
        </p>

        <p>
          Zukünftig werden hier auch die Organisationen angezeigt, in welchen
          der Citizen Mitglied ist.
        </p>

        <Link href={image20260301CitizenPopover.src}>
          <ChangelogImage
            src={image20260301CitizenPopover}
            alt=""
            isAboveTheFold
          />
        </Link>
      </>
    ),
  },

  {
    key: "2026-02-14-tooltip-für-rolle",
    date: "2026-02-14",
    title: "Tooltip für Rollen",
    tags: ["Neu", "Citizen"],
    body: () => (
      <>
        <p>
          Rollen haben nun ein Tooltip in welchem alle Details zu der jeweiligen
          Rolle angezeigt werden. Auch kann direkt hier die jeweilige Rolle von
          einem Citizen entfernt werden.
        </p>

        <p>
          Zukünftig wird hier das aktuelle Level von levelbaren Rollen gezeigt.
          Auch kann direkt hier das Level angepasst werden.
        </p>

        <Link href={image20260214RoleTooltip.src}>
          <ChangelogImage src={image20260214RoleTooltip} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2026-02-06-projekte",
    date: "2026-02-06",
    title: "Projekte",
    tags: ["Neu", "Apps"],
    body: () => (
      <>
        <p>
          Mit der neuen App &ldquo;Projekte&rdquo; kannst du nun den Fortschritt
          unserer Org-internen Projekte verfolgen.
        </p>

        <p>Diese App wird bereitgestellt von GeronBraginson und Redilian.</p>

        <p>
          Die App ist zu finden unter{" "}
          <Link
            href="/app/external/projects"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Projekte
          </Link>
        </p>
      </>
    ),
  },

  {
    key: "2026-01-31-akzeptanzdatum-bei-auszahlungsstatus-anzeigen",
    date: "2026-01-31",
    title: "Akzeptanzdatum bei Auszahlungsstatus anzeigen",
    tags: ["Änderung", "Gewinnausschüttung"],
    body: () => (
      <p>
        Bei ausstehenden Auszahlungen wird nun das Datum der Zustimmung
        angezeigt, damit besser nachvollzogen werden kann, wann die Zustimmung
        erfolgt ist.
      </p>
    ),
  },

  {
    key: "2026-01-26-favicon-aktualisiert",
    date: "2026-01-26",
    title: "Favicon aktualisiert",
    tags: ["Änderung"],
    body: () => (
      <p>Das Favicon zeigt jetzt das SAM-Logo auf schwarzem Hintergrund.</p>
    ),
  },

  {
    key: "2026-01-18-transaktion-erstellen-über-topbar",
    date: "2026-01-18",
    title: "Transaktion erstellen über TopBar",
    tags: ["Neu", "SILC"],
    body: () => (
      <p>
        Du kannst jetzt SILC-Transaktionen direkt über den
        &ldquo;Neu&rdquo;-Button in der TopBar erstellen.
      </p>
    ),
  },

  {
    key: "2026-01-02-neuer-avatar-rahmen",
    date: "2026-01-02",
    title: "Neuer Avatar-Rahmen",
    tags: ["Änderung", "Avatar Creator"],
    body: () => (
      <>
        <p>
          Der Rahmen im Avatar Creator wurde durch ein neues Design
          ausgetauscht.
        </p>

        <p>
          Du findest den Avatar Creator unter{" "}
          <Link
            href="/app/avatar-creator"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Avatar Creator
          </Link>
          .
        </p>
      </>
    ),
  },

  {
    key: "2025-12-06-neue-statistiken",
    date: "2025-12-06",
    title: "Neue Statistiken",
    tags: ["Neu", "Statistiken"],
    requiresAuth: { resource: "globalStatistics", action: "read" },
    body: () => (
      <>
        <p>
          Die Statistiken zeigen nun auch, wie viel neue SILC an einem Tag
          verteilt wurden. Zusätzlich gibt es Verläufe für die Anzahl an
          registrierten Nutzern, Citizens und Organisationen.
        </p>

        <p>Alle Diagramme enthalten nun einen direkten Vergleich zum Vortag.</p>

        <p>
          Du findest die Ansicht unter{" "}
          <Link
            href="/app/statistics"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Statistiken
          </Link>
          .
        </p>
      </>
    ),
  },

  {
    key: "2025-12-02-schusswaffen-und-messer",
    date: "2025-12-02",
    title: "Schusswaffen und Messer",
    tags: ["Neu", "Cornerstone Image Browser"],
    body: () => (
      <>
        <p>
          Der Cornerstone Image Browser enthält nun auch Schusswaffen und Messer
          von Cornerstone.
        </p>

        <p>
          Dieser ist verfügbar unter{" "}
          <Link
            href="/app/tools/cornerstone-image-browser"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Cornerstone Image Browser
          </Link>
        </p>
      </>
    ),
  },

  {
    key: "2025-12-02-statistiken",
    date: "2025-12-02",
    title: "Statistiken",
    tags: ["Neu", "Statistiken"],
    requiresAuth: { resource: "globalStatistics", action: "read" },
    body: () => (
      <>
        <p>
          Es werden nun täglich Statistiken zur Nutzung des SAM erfasst. Zu
          Beginn werden Schiffsvarianten, Rollen, Logins und Events gezählt.
        </p>

        <p>
          Diese sind einsehbar unter{" "}
          <Link
            href="/app/statistics"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Statistiken
          </Link>
        </p>

        <p>
          Es gibt eine neue Berechtigung unter &ldquo;Sonstiges&rdquo; um den
          Zugriff auf diese Statistiken zu limitieren.
        </p>
      </>
    ),
  },

  {
    key: "2025-11-25-schwarzmarkt-ankauf-umbenannt",
    date: "2025-11-25",
    title: "Schwarzmarkt-Ankauf umbenannt",
    tags: ["Änderung", "Apps"],
    body: () => (
      <>
        <p>
          Die App &ldquo;Schwarzmarkt-Ankauf&rdquo; wurde in
          &ldquo;Scrapper&apos;s Codex&rdquo; umbenannt. Bisherige Links werden
          automatisch auf die neue URL weitergeleitet.
        </p>

        <p>
          Die App ist zu finden unter{" "}
          <Link
            href="/app/external/scrappers-codex"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Scrapper&apos;s Codex
          </Link>
        </p>
      </>
    ),
  },

  {
    key: "2025-11-11-rolle-änderungen-in-der-aktivität",
    date: "2025-11-11",
    title: "Rollen-Änderungen in der Aktivität",
    tags: ["Neu", "Spynet"],
    body: () => (
      <>
        <p>
          Die Aktivitätsseite im Spynet zeigt nun auch Änderungen an
          Rollen-Zuweisungen von Citizens an. Neben den bisherigen Änderungen an
          Organisationen werden jetzt auch hinzugefügte und entfernte Rollen
          angezeigt.
        </p>

        <p>
          Die Einträge werden automatisch basierend auf deinen Berechtigungen
          gefiltert, sodass du nur Änderungen an Rollen siehst, für die du
          Leserechte hast.
        </p>

        <p>
          Du findest die Aktivität unter:{" "}
          <Link
            href="/app/spynet/activity"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Spynet &gt; Aktivität
          </Link>
        </p>
      </>
    ),
  },

  {
    key: "2025-11-08-aufstellung-kopieren",
    date: "2025-11-08",
    title: "Aufstellung kopieren",
    tags: ["Neu", "Events"],
    body: () => (
      <>
        <p>
          Für die Aufstellung eines Events gibt es nun die Möglichkeit die
          Aufstellung eines anderen Events zu kopieren.
        </p>

        <p>
          Klick dazu einfach bei deiner Event-Aufstellung neben den Button
          &ldquo;Hinzufügen&rdquo; auf das{" "}
          <FaCopy className="inline text-interaction-500" />
          -Symbol und wähle das Event aus von welchem du die Aufstellung
          kopieren möchtest.
        </p>

        <p>
          Die kopierten Posten und Gruppen werden dann in deine aktuelle
          Aufstellung übernommen.
        </p>
      </>
    ),
  },

  {
    key: "2025-11-01-benachrichtigung-bei-veröffentlichung-der-aufstellung",
    date: "2025-11-01",
    title: "Benachrichtigung bei Veröffentlichung der Aufstellung",
    tags: ["Neu"],
    body: () => (
      <>
        <p>
          Es gibt nun die Möglichkeit, sich benachrichtigen zu lassen, wenn die
          Aufstellung eines Events veröffentlicht wird.
        </p>

        <p>
          Die neue Benachrichtigung kann aktiviert werden unter:{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Account &gt; Benachrichtigungen
          </Link>
        </p>
      </>
    ),
  },

  {
    key: "2025-10-31-überarbeitung-der-benachrichtigungen",
    date: "2025-10-31",
    title: "Überarbeitung der Benachrichtigungen",
    tags: ["Änderung"],
    body: () => (
      <>
        <p>
          Das Benachrichtigungssystem wurde grundlegend überarbeitet. Mit der
          Überarbeitung wurden zusätzliche Benachrichtigungen implementiert.
          Außerdem können Browser-Benachrichtigungen nun auf mehr Geräten und
          Browsern empfangen werden. Zudem bietet die Überarbeitung, dass
          zukünftig zusätzliche Empfangskanäle wie On-Site, Discord und E-Mail
          unterstützt werden.
        </p>

        <p>
          Hier kannst du deine Benachrichtigungseinstellungen anpassen:{" "}
          <Link
            href="/app/account/notifications"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Account &gt; Benachrichtigungen
          </Link>
        </p>

        <p className="text-neutral-500">
          Die bisherigen Einstellungen konnten nicht übernommen werden.
        </p>
      </>
    ),
  },

  {
    key: "2025-10-26-avatar-creator",
    date: "2025-10-26",
    title: "Avatar Creator",
    tags: ["Neu"],
    body: () => (
      <>
        <p>
          Der neue Avatar Creator hilft dir dabei, dein Profilbild schnell in
          den offiziellen Rahmen zu setzen. Lade einfach dein Bild hoch, passe
          Position und Größe an und exportiere das Ergebnis direkt aus dem
          Browser.
        </p>

        <p>
          Du findest das Tool unter{" "}
          <Link
            href="/app/avatar-creator"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; Avatar Creator
          </Link>
          .
        </p>

        <p>
          Hintergründe können optional eingefärbt werden, und du kannst
          entscheiden, ob der Rahmen vor oder hinter deinem Bild liegen soll.
        </p>
      </>
    ),
  },

  {
    key: "2025-10-13-änderungsverlauf-für-rolle",
    date: "2025-10-13",
    title: "Änderungsverlauf für Rollen",
    tags: ["Neu"],
    body: () => (
      <>
        <p>
          Auf der Citizen-Detailseite im Spynet gibt es nun den neuen Reiter
          &ldquo;Rollen&rdquo;. Von hier aus können nun dem Citizen Rollen
          hinzugefügt und entfernt werden. Zudem gibt es hier nun einen Verlauf
          aller Änderungen an den Rollen dieses Citizen.
        </p>

        <Link href={image20251013rolesHistory.src}>
          <ChangelogImage src={image20251013rolesHistory} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2025-10-12-verfallsdatum-für-rolle",
    date: "2025-10-12",
    title: "Verfallsdatum für Rollen",
    tags: ["Neu"],
    body: () => (
      <>
        <p>
          Einer Rolle kann nun ein optionales Verfallsdatum gegeben werden.
          Dieses Datum wird in Anzahl an Tagen angegeben. Sollte sich ein
          Citizen mit dieser Rolle innerhalb dieses Datums nicht einmal im SAM
          angemeldet haben, wird die Rolle automatisch entfernt.
        </p>

        <p>
          Hierüber kann bspw. die Login-Berechtigung für inaktiven Member
          automatisch entfernt werden.
        </p>
      </>
    ),
  },

  {
    key: "2025-10-07-sincome",
    date: "2025-10-07",
    title: "SINcome",
    tags: ["Neu"],
    body: () => (
      <>
        <p>Die neue SINcome-App ist nun live.</p>
        <p>
          Mit SINcome machst du deine SILC zu Geld. Verdiene über den jeweils
          aktiven SINcome-Zeitraum SILC und lasse sie dir im Anschluss als aUEC
          auszahlen.
        </p>

        <p>
          <strong>Hinweis:</strong> Für jeden Zeitraum musst du während der
          Auszahlungsphase einmal händisch bestätigen, dass du die Auszahlung
          empfangen kannst. Nähere Details hierzu findest du in der App.
        </p>

        <p>
          Die App ist zu finden unter{" "}
          <Link
            href="/app/sincome"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps &gt; SINcome
          </Link>
        </p>

        <Link href={image20251007sincome.src}>
          <ChangelogImage src={image20251007sincome} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2025-10-02-mithilfe",
    date: "2025-10-02",
    title: "Mithilfe",
    tags: ["Ankündigung"],
    body: () => (
      <>
        <p>
          Du hast eine Idee, einen Verbesserungsvorschlag oder einen Wunsch
          f&uuml;r&apos;s SAM? Oder, du m&ouml;chtest sogar selbst an der
          Entwicklung des SAM mitwirken?
        </p>

        <p>
          Unter{" "}
          <Link
            href="/app/help/contributing"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Hilfe &gt; Mithilfe
          </Link>{" "}
          bekommst du nun eine Übersicht dar&uuml;ber, wie du uns bei der
          Entwicklung des SAM unterstützen kannst.
        </p>
      </>
    ),
  },

  {
    key: "2025-09-28-aufzüge-in-contested-zones-und-asd-facilities",
    date: "2025-09-28",
    title: "Aufzüge in Contested Zones und ASD Facilities",
    tags: ["Log Analyzer", "Neu"],
    body: () => (
      <>
        <p>
          Das Benutzen von Aufzügen in den Contested Zones und ASD Facilities
          wird nun erkannt. Es wird auch das Benutzen durch andere Spieler
          erkannt.
        </p>

        <p>Vielen Dank an O-C für das Herausfinden dieser Log-Einträge.</p>

        <p>
          Ebenso vielen Dank an Zettman für das Korrigieren einiger Einträge.
        </p>
      </>
    ),
  },

  {
    key: "2025-09-28-filter-zurückgesetzt",
    date: "2025-09-28",
    title: "Filter zurückgesetzt",
    tags: ["Log Analyzer", "Änderungen"],
    body: () => (
      <p>
        Um zukünftig mehr Filter im Log Analyzer anzubieten, musste ich die
        Datenstruktur dieser ändern. Dazu haben sich eure aktuell eingestellten
        Filter zurückgesetzt.
      </p>
    ),
  },

  {
    key: "2025-09-08-strg-k-umsortiert",
    date: "2025-09-08",
    title: "Strg + K umsortiert",
    tags: ["Änderungen"],
    body: () => <p>Es gab Anpassungen an der Sortierung vom Strg + K Menü.</p>,
  },

  {
    key: "2025-09-06-layout-überarbeitung",
    date: "2025-09-06",
    title: "Layout-Überarbeitung",
    tags: ["Änderungen"],
    body: () => (
      <>
        <p>
          Alle Apps wurden nun in ein neues einheitliches Layout überführt.
          Dieses Layout ist wie folgt strukturiert:
        </p>

        <Link href={image20250906NewLayout.src}>
          <ChangelogImage src={image20250906NewLayout} alt="" />
        </Link>
      </>
    ),
  },

  {
    key: "2025-09-05-accounteinstellungen-und-benachrichtigungen",
    date: "2025-09-05",
    title: "Accounteinstellungen und Benachrichtigungen",
    tags: ["Neu", "Änderungen"],
    body: () => (
      <>
        <p>
          Sämtliche Benachrichtigungen werden nun in den neuen{" "}
          <Link
            href="/app/account"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Accounteinstellungen
          </Link>{" "}
          verwaltet. Um dahin zu gelangen, klicke auf dein Avatar oben rechts
          und dann auf &ldquo;Einstellungen&rdquo;. Alternativ kannst du oben
          links unter Apps &ldquo;Account&rdquo; wählen.
        </p>

        <p>
          Zukünftig wird es auch möglich sein sich über Discord benachrichtigen
          zu lassen.
        </p>
      </>
    ),
  },

  {
    key: "2025-09-05-spynet-unterseiten-verschoben",
    date: "2025-09-05",
    title: "Spynet-Unterseiten verschoben",
    tags: ["Änderungen"],
    body: () => (
      <p>
        Die Links zu den Unterseiten des Spynet (Aktivität, Citizen, Notizen,
        Sonstige) wurden in die neue Sidebar der Spynet-App verschoben.
      </p>
    ),
  },

  {
    key: "2025-09-05-flotten-app-mit-sidebar",
    date: "2025-09-05",
    title: "Flotten-App mit Sidebar",
    tags: ["Änderungen"],
    body: () => (
      <p>
        Für die Flotten-App wurde nun ebenfalls das neue Sidebar-Layout
        übernommen.
      </p>
    ),
  },

  {
    key: "2025-08-27-apps-link",
    date: "2025-08-27",
    title: "Apps-Link",
    tags: ["Änderung"],
    body: () => (
      <p>Der Link zu den Apps ist in die Topbar gewandet, oben links.</p>
    ),
  },

  {
    key: "2025-08-27-rolle-und-benutzer-iam",
    date: "2025-08-27",
    title: "Rollen und Benutzer -> IAM",
    tags: ["Änderung"],
    requiresAuth: { resource: "role", action: "manage" },
    body: () => (
      <p>
        Die Seiten Rollen, Berechtigungsmatrix und Benutzer wurden
        zusammengeführt und sind nun über die App &ldquo;IAM&rdquo; erreichbar.
      </p>
    ),
  },

  {
    key: "2025-08-26-topbar",
    date: "2025-08-26",
    title: "Topbar",
    tags: ["Änderung"],
    body: () => (
      <p>
        Es gibt nun eine Topbar. Diese wurde implementiert um zukünftigen
        Funktionen einen Platz zu bieten. Hier sind bereits ein paar Funktionen
        aus der aktuellen Hauptnavigation hingewandert, Strg + K-Menü und
        Abmelden.
      </p>
    ),
  },

  {
    key: "2025-08-24-npc-kills-ausblenden",
    date: "2025-08-24",
    title: "NPC-Kills ausblenden",
    tags: ["Log Analyzer", "Neu"],
    body: () => (
      <p>
        Im Log Analyzer gibt es nun einen neuen Filter um Kills von NPCs
        auszublenden.
      </p>
    ),
  },

  {
    key: "2025-08-24-tasks-übersicht-redesign",
    date: "2025-08-24",
    title: "Tasks-Übersicht Redesign",
    tags: ["Tasks", "Änderung"],
    body: () => (
      <p>
        Die Tasks-Übersicht wurde neu gestaltet, um zusätzliche Filter zu
        ermöglichen.
      </p>
    ),
  },

  {
    key: "2025-08-16-tools-apps",
    date: "2025-08-16",
    title: "Tools -> Apps",
    tags: ["Änderung"],
    body: () => (
      <>
        <p>
          Um der wachsenden Anzahl von Funktionen im SAM gerecht zu werden, gibt
          es nun unter{" "}
          <Link
            href="/app/apps"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Apps
          </Link>{" "}
          eine Übersicht mit allen Apps und Tools.
        </p>

        <p>
          Diese Übersicht ist in der Hauptnavigation hinter dem Icon{" "}
          <AiFillAppstore className="inline-block align-middle text-brand-red-500" />{" "}
          zu finden.
        </p>

        <p>
          Zukünftig wird es möglich sein, dass Nutzer ihre eigene
          Hauptnavigation individualisieren können, indem sie einzelne Apps
          dieser hinzufügen oder entfernen können.
        </p>
      </>
    ),
  },

  {
    key: "2025-07-25-teamübersicht",
    date: "2025-07-25",
    title: "Teamübersicht",
    tags: ["Karriere", "Neu"],
    body: () => (
      <p>
        Unter{" "}
        <Link
          href="/app/career/team"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
        >
          Karriere &gt; Team
        </Link>{" "}
        gibt es nun eine stets aktuelle Übersicht der Teammitglieder und
        Ansprechpartner.
      </p>
    ),
  },

  {
    key: "2025-06-22-shard-beitritt",
    date: "2025-06-22",
    title: "Shard-Beitritt",
    tags: ["Log Analyzer", "Neu"],
    body: () => (
      <p>Es wird nun angezeigt, wenn man selber einem Shard beitritt.</p>
    ),
  },

  {
    key: "2025-06-14-neues-design",
    date: "2025-06-14",
    title: "Neues Design",
    tags: ["Strg + K", "Änderung"],
    body: () => (
      <>
        <p>Das Strg + K Menü wurde auf den aktuellen Stand gebracht.</p>
        <ChangelogImage src={image20250614CmdK} alt="" isAboveTheFold />
      </>
    ),
  },

  {
    key: "2025-06-06-ein-ausklappare-navigation",
    date: "2025-06-06",
    title: "Ein-/ausklappare Navigation",
    tags: ["Neu"],
    body: () => (
      <>
        <p>Die Navigation ist nun ein-/ausklappbar.</p>

        <p>
          Mit der Zeit wird das restliche Interface an den mehr verfügbaren
          Platz angepasst.
        </p>

        <div className="flex items-start justify-between gap-2">
          <div className="w-2/3">
            <ChangelogImage src={image20250609Uncollapsed} alt="" />
          </div>

          <div className="w-1/3">
            <ChangelogImage src={image20250609Collapsed} alt="" />
          </div>
        </div>
      </>
    ),
  },

  {
    key: "2025-06-06-monatliches-gehalt-auf-dem-dashboard",
    date: "2025-06-06",
    title: "Monatliches Gehalt auf dem Dashboard",
    tags: ["SILC", "Neu"],
    body: () => (
      <p>
        In der SILC-Kachel auf dem Dashboard ist nun das eigene monatliche
        Gehalt sichtbar.
      </p>
    ),
  },

  {
    key: "2025-06-05-berechtigungsmatrix",
    date: "2025-06-05",
    title: "Berechtigungsmatrix",
    tags: ["Rollen", "Neu"],
    requiresAuth: { resource: "role", action: "manage" },
    body: () => (
      <p>
        Unter{" "}
        <Link
          href="/app/roles/permission-matrix"
          className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
        >
          Rollen &gt; Berechtigungsmatrix
        </Link>{" "}
        gibt es nun eine Darstellung aller Rollen und deren Berechtigungen in
        Matrixform.
      </p>
    ),
  },

  {
    key: "2025-06-01-leichen-in-der-umgebung",
    date: "2025-06-01",
    title: "Leichen in der Umgebung",
    tags: ["Log Analyzer", "Neu"],
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <p>
        Der Log Analyzer wertet nun Log-Einträge aus, die auf eine Leiche in der
        Umgebung hinweisen. Nach meinem Verständnis werden diese Einträge nur
        einmal pro Leiche geloggt. Hierüber können bspw. Tode erkannt werden,
        die man selber nicht verursacht hat.
      </p>
    ),
  },

  {
    key: "2025-05-31-kill-feed-overlay",
    date: "2025-05-31",
    title: "Kill Feed Overlay",
    tags: ["Log Analyzer", "Neu"],
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <>
        <p>
          Der Log Analyzer hat nun ein Overlay, welches über dem Star Citizen
          Fenster positioniert werden kann. In diesem wird der Kill Feed
          gezeigt, wenn automatisches aktualisieren aktiv ist.
        </p>

        <ChangelogImage
          src={image20250531Overlay}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-05-31-letzten-einstellungen",
    date: "2025-05-31",
    title: "Letzten Einstellungen",
    tags: ["Log Analyzer", "Neu"],
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <>
        <p>
          Die letzte Einstellung von &ldquo;Automatisch aktualisieren&rdquo;
          bleibt nun bestehen.
        </p>

        <p>
          Es gibt nun eine Möglichkeit den letzten ausgewählten Ordner
          wiederzuverwenden.
        </p>
      </>
    ),
  },

  {
    key: "2025-05-31-dogfight-trainer",
    date: "2025-05-31",
    title: "Dogfight Trainer",
    tags: ["Dogfight Trainer", "Tools", "Neu"],
    body: () => (
      <>
        <p>
          Der{" "}
          <Link
            href="/app/dogfight-trainer"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Dogfight Trainer
          </Link>{" "}
          ist nun direkt unter Tools verfügbar.
        </p>

        <p>
          Zeige deinen Dogfight Skill in unserer Hommage an den Klassiker,
          Asteroids. Achte darauf was du abschießt!
        </p>
      </>
    ),
  },

  {
    key: "2025-05-30-verlinkung-von-handles",
    date: "2025-05-30",
    title: "Verlinkung von Handles",
    tags: ["Log Analyzer", "Neu"],
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <p>
        Die Handles im Log Analyzer verlinken nun zu den Profilen auf der Seite
        von Roberts Space Industries.
      </p>
    ),
  },

  {
    key: "2025-05-30-automatisches-aktualisieren",
    date: "2025-05-30",
    title: "Automatisches aktualisieren",
    tags: ["Log Analyzer", "Neu"],
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <p>
        Es kann nun ein Interval aktiviert werden, durch welchen die Logs alle
        10 Sekunden aktualisiert werden. Neue Einträge werden für 30 Sekunden
        hervorgehoben.
      </p>
    ),
  },

  {
    key: "2025-05-29-eventorganisator-in-der-teilnehmerliste",
    date: "2025-05-29",
    title: "Eventorganisator in der Teilnehmerliste",
    tags: ["Events", "Änderung"],
    body: () => (
      <p>
        Der Eventorganisator wird nun nicht mehr automatisch in der
        Teilnehmerliste mit aufgenommen, wenn er in Discord nicht auf Teilnehmen
        geklickt hat.
      </p>
    ),
  },

  {
    key: "2025-05-29-log-analyzer",
    date: "2025-05-29",
    title: "Log Analyzer",
    tags: ["Log Analyzer", "Tools", "Neu"],
    requiresAuth: { resource: "logAnalyzer", action: "read" },
    body: () => (
      <>
        <p>
          Unter Tools gibt es nun den{" "}
          <Link
            href="/app/tools/log-analyzer"
            className="text-interaction-500 hover:text-interaction-300 focus-visible:text-interaction-300"
          >
            Log Analyzer
          </Link>
          . Dieser wertet die Game Logs von Star Citizen aus um nach Kills zu
          filtern.
        </p>

        <ChangelogImage
          src={image20250529LogAnalyzer}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-05-25-selbstständiges-abschließen-von-tasks",
    date: "2025-05-25",
    title: "Selbstständiges Abschließen von Tasks",
    tags: ["Tasks", "Neu"],
    body: () => (
      <p>
        Für personalisierte und Gruppen-Tasks gibt es nun die Möglichkeit, dass
        diese von den zugewiesenen Citizen selbstständig abgeschlossen werden
        können. Diese Option kann unter dem Reiter &ldquo;Zielgruppe&rdquo; beim
        Erstellen eines Tasks aktiviert werden.
      </p>
    ),
  },

  {
    key: "2025-05-17-cornerstone-image-browser-update",
    date: "2025-05-17",
    title: "Cornerstone Image Browser",
    tags: ["Cornerstone Image Browser", "Tools", "Neu"],
    body: () => (
      <p>
        Es stehen nun auch die Bilder für Hüte, Brillen, Handschuhe, Jacken,
        Oberteile, Jumpsuits, Hosen und Schuhe zur Verfügung.
      </p>
    ),
  },

  {
    key: "2025-05-17-github-flavored-markdown",
    date: "2025-05-17",
    title: "GitHub Flavored Markdown",
    tags: ["Tasks", "Neu"],
    body: () => (
      <p>
        Die Beschreibung und der Belohnungstext unterstützen nun{" "}
        <Link
          href="https://github.github.com/gfm/"
          target="_blank"
          className="text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300"
        >
          GitHub Flavored Markdown
        </Link>
        . Dadurch werden u.a. nun Links automatisch erkannt und Zeilenumbrüche
        können mit einem einfachen Enter gesetzt werden.
      </p>
    ),
  },

  {
    key: "2025-05-17-tasks-auf-dem-dashboard",
    date: "2025-05-17",
    title: "Tasks auf dem Dashboard",
    tags: ["Tasks", "Neu"],
    body: () => (
      <p>Angenommene Tasks werden nun zusätzlich im Dashboard gezeigt.</p>
    ),
  },

  {
    key: "2025-05-16-cornerstone-image-browser",
    date: "2025-05-16",
    title: "Cornerstone Image Browser",
    tags: ["Cornerstone Image Browser", "Tools", "Neu"],
    body: () => (
      <>
        <p>
          Unter dem Navigationspunkt{" "}
          <Link
            href="/app/tools"
            className="text-brand-red-500 hover:text-brand-red-300 focus-visible:text-brand-red-300"
          >
            Tools
          </Link>{" "}
          gibt es nun den <strong>Cornerstone Image Browser</strong>. Hier
          können die Bilder von Cornerstone nebeneinander dargestellt werden, um
          sie visuell einfach vergleichen zu können.
        </p>

        <ChangelogImage
          src={image20250516CornerstoneImageBrowser}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-05-16-tasks-bugfixes",
    date: "2025-05-16",
    title: "Tasks",
    body: () => (
      <>
        <p>
          Es wurde ein Fehler behoben, durch den das Teilnehmerlimit nicht auf
          unbegrenzt gestellt werden konnte.
        </p>

        <p>
          Es wurde ein Fehler behoben, durch den eine SILC-Belohnung nicht
          nachträglich verändert werden konnte.
        </p>

        <p>
          Es ist nun möglich eine negative SILC-Belohnung zu erstellen. Dies
          kann u.a. zum Verkauf von Gegenständen genutzt werden.
        </p>

        <p>
          Es wird nun in jedem Fall ein Hinweis angezeigt, wenn das Annehmen
          oder Aufgeben eines Tasks deaktiviert ist.
        </p>

        <p>Es wurden ein paar Texte verändert zur besseren Verständlichkeit.</p>

        <p>
          Es wurden ein paar visuelle Veränderungen vorgenommen zur besseren
          Verständlichkeit.
        </p>
      </>
    ),
  },

  {
    key: "2025-05-15-tasks-zuweisung-benachrichtigung",
    date: "2025-05-15",
    title: "Tasks",
    body: () => (
      <p>
        Es gibt nun die Möglichkeit sich benachrichtigen zu lassen, wenn einem
        ein Task zugewiesen wird.
      </p>
    ),
  },

  {
    key: "2025-05-13-tasks-markdown",
    date: "2025-05-13",
    title: "Tasks",
    body: () => (
      <p>
        Die Beschreibung und der Belohnungstext unterstützen nun
        Markdown-Formatierung.
      </p>
    ),
  },

  {
    key: "2025-05-12-tasks-details",
    date: "2025-05-12",
    title: "Tasks",
    body: () => (
      <>
        <p>
          Die Details zu einem Task sind nun auf einer separaten Seiten zu
          finden.
        </p>

        <p>
          Beschreibung und Freitext-Belohnung können nun 2048 Zeichen lang sein.
        </p>
      </>
    ),
  },

  {
    key: "2025-05-02-neu-silc-gehälter",
    date: "2025-05-02",
    title: "Neu: SILC-Gehälter",
    body: () => (
      <p>
        Über SILC-Gehälter können Rollen einen monatlichen SILC-Betrag
        überwiesen werden.
      </p>
    ),
  },

  {
    key: "2025-04-23-tasks-sichtbarkeit-auf-rolle-einschränken",
    date: "2025-04-23",
    title: "Tasks",
    body: () => (
      <>
        <p>Weiterentwicklung des neuen Tasks System</p>

        <p>
          <strong>Sichtbarkeit auf Rollen einschränken</strong>
        </p>

        <p>
          Tasks können nun optional auf Rolle eingeschränkt werden. Hierbei gibt
          es die Möglichkeit den Task vollständig zu verstecken oder auf
          &ldquo;nicht-annehmbar&rdquo; zu schalten.
        </p>
      </>
    ),
  },

  {
    key: "2025-04-23-eventbelohnung",
    date: "2025-04-23",
    title: "Eventbelohnung",
    body: () => (
      <p>
        Im Teilnehmer-Reiter der Events gibt es nun eine Möglichkeit eine
        SILC-Transaktion zu starten, welche alle Teilnehmer vorausgefüllt hat.
        Vor dem Speichern können die Empfänger noch bearbeitet werden.
      </p>
    ),
  },

  {
    key: "2025-04-21-tasks-geschlossene-tasks",
    date: "2025-04-21",
    title: "Tasks",
    body: () => (
      <>
        <p>Weiterentwicklung des neuen Tasks System</p>
        <p>
          <strong>Geschlossene Tasks</strong>
        </p>

        <p>
          Es gibt nun eine separate Ansicht für geschlossene Tasks (erfüllt,
          abgebrochen, abgelaufen).
        </p>

        <p>
          <strong>Tasks verwalten</strong>
        </p>

        <p>
          Citizen mit der Berechtigung <em>Tasks verwalten</em> sehen nun auch
          personalisierte Tasks, welche nicht von ihnen selber erstellt wurden.
        </p>
      </>
    ),
  },

  {
    key: "2025-04-14-tasks-wiederholungen",
    date: "2025-04-14",
    title: "Tasks",
    body: () => (
      <>
        <p>Weiterentwicklung des neuen Tasks System</p>

        <p>
          <strong>Wiederholungen</strong>
        </p>

        <p>
          Für Tasks kann nun eingestellt werden wie häufig dieser wiederholt
          werden kann. Wenn ein wiederholbarer Task abgeschlossen, wird dieser
          automatisiert dupliziert und neu erstellt.
        </p>
      </>
    ),
  },

  {
    key: "2025-04-13-tasks-gruppen-tasks",
    date: "2025-04-13",
    title: "Tasks",
    body: () => (
      <>
        <p>Weiterentwicklung des neuen Tasks System</p>

        <p>
          <strong>Gruppen-Tasks</strong>
        </p>

        <p>
          Erstelle eine Aufgabe und weise sie einer Gruppen von Citizen zu.
          Diese Aufgabe kann nur von ihnen gesehen und erfüllt werden.
        </p>

        <p>
          <strong>Task erstellen</strong>
        </p>

        <p>
          Bei Mehrfachauswahl von Citizen kann nun eine Rolle ausgewählt werden
          um direkt alle Citizen mit dieser Rolle hinzuzufügen.
        </p>

        <p>
          <strong>Task abschließen</strong>
        </p>

        <p>
          Im Bestätigungsdialog wird nun zusätzlich abgefragt wer den Task
          erfüllt hat.
        </p>
      </>
    ),
  },

  {
    key: "2025-04-12-tasks-erste-version",
    date: "2025-04-12",
    title: "Tasks",
    body: () => (
      <>
        <p>Die erste Version des Tasks System wurde implementiert.</p>

        <p>
          <strong>Öffentliche Tasks</strong>
        </p>

        <p>
          Erstelle eine Aufgabe, die von jemand beliebigen angenommen und
          erfüllt werden kann.
        </p>

        <p>
          <strong>Personalisierte Tasks</strong>
        </p>

        <p>
          Erstelle eine Aufgabe und weise sie einem bestimmten Citizen zu. Diese
          Aufgabe kann nur von ihm gesehen und erfüllt werden.
        </p>

        <p>
          <strong>Belohnungen</strong>
        </p>

        <p>
          Wähle zwischen SILC vom eigenen Konto, generieren von neuen SILC oder
          einem Freitext als Belohnung für das Erfüllen eines Tasks.
        </p>

        <p>
          <em>
            Das System befindet sich aktuell im Test und wird die nächsten Tage
            weiter ausgerollt.
          </em>
        </p>
      </>
    ),
  },

  {
    key: "2025-04-08-bug-keinem-posten-zugeordnet",
    date: "2025-04-08",
    title: "Bug: Keinem Posten zugeordnet",
    body: () => (
      <p>
        Es wurde ein Fehler behoben, welcher dazu führte, dass die Citizen in
        der Liste &ldquo;Keinem Posten zugeordnet&rdquo; nicht korrekt berechnet
        wurden.
      </p>
    ),
  },

  {
    key: "2025-04-05-filter",
    date: "2025-04-05",
    title: "Filter",
    body: () => (
      <p>
        In den Filtern für die Spynet-Listen muss nun nicht mehr auf Speichern
        geklickt werden.
      </p>
    ),
  },

  {
    key: "2025-03-29-suche-nach-handle-anstatt-internal-id",
    date: "2025-03-29",
    title: "Suche nach Handle anstatt Internal ID",
    body: () => (
      <>
        <p>
          In diversen Formularen (Strafpunkteeintrag, Eventmanager, SILC
          Transaktion) kann nun ein Citizen durch seinen Handle gesucht und
          hinzugefügt werden anstatt der Internal ID.
        </p>

        <ChangelogImage
          src={image20250329CitizenHandle}
          alt=""
          className="self-center"
          isAboveTheFold
        />
      </>
    ),
  },

  {
    key: "2025-03-29-bug-korrekte-einordnung-je-nach-voraussetzung",
    date: "2025-03-29",
    title: "Bug: Korrekte Einordnung je nach Voraussetzung",
    body: () => (
      <p>
        Es wurde ein Fehler in der Eventaufstellung behoben, welcher dazu
        führte, dass Citizen nicht korrekt eingeordnet wurden je nachdem, ob die
        Voraussetzungen (erforderliches Schiff) eines Posten erfüllt wurden oder
        nicht.
      </p>
    ),
  },

  {
    key: "2025-03-23-dragndrop-in-der-eventaufstellung",
    date: "2025-03-23",
    title: "Drag'n'Drop in der Eventaufstellung",
    body: () => (
      <>
        <p>
          Die Posten in der Eventaufstellung können nun per
          Drag&apos;n&apos;Drop verschoben werden.
        </p>

        <p>
          Dazu einfach an den 6 Punkten an der linken Seite ziehen und den
          Posten dahin verschieben, wo er hin soll. Ablageflächen werden grün
          hervorgehoben. Wird ein Posten an die obere bzw. untere Kante eines
          anderen Posten gezogen, wird dieser davor bzw. danach eingeordnet.
          Wird ein Posten auf die untere rechte Ecke eines anderen Postens
          gezogen, wird dieser Posten als Kindposten eingeordnet.
        </p>

        <ChangelogImage
          src={image20250323LineupDragNDrop}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-03-22-alternativen-zu-erforderlichen-schiffen",
    date: "2025-03-22",
    title: "Alternativen zu erforderlichen Schiffen",
    body: () => (
      <>
        <p>
          In der Eventaufstellung können nun mehrere Schiffe als erforderliches
          Schiff hinzugefügt werden.
        </p>

        <ChangelogImage
          src={image20250322RequiredVariantsTooltip}
          alt=""
          className="self-center"
        />

        <ChangelogImage
          src={image20250322RequiredVariantsEdit}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-03-16-organisationen-von-citizen",
    date: "2025-03-16",
    title: "Organisationen von Citizen",
    body: () => (
      <p>
        Für Citizen im Spynet gibt es nun den
        &ldquo;Organisationen&rdquo;-Reiter. Dieser listet alle aktuellen
        Organisationen sowie den Verlauf von Ein- und Austritten (sofern
        eingetragen).
      </p>
    ),
  },

  {
    key: "2025-03-15-zusätzliche-eventmanager",
    date: "2025-03-15",
    title: "Zusätzliche Eventmanager",
    body: () => (
      <>
        <p>
          Events können nun zusätzliche Manager hinzugefügt werden. Diese haben
          die gleichen Berechtigungen wie die Organisatoren.
        </p>

        <ChangelogImage
          src={image20250315EventManagers}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-03-15-eventaufstellung-de-aktivieren",
    date: "2025-03-15",
    title: "Eventaufstellung de-/aktivieren",
    body: () => (
      <>
        <p>
          Die Aufstellung eines Events kann nun de-/aktiviert werden. Solang die
          Aufstellung deaktiviert ist, kann sie nur von einem Eventorganisator
          eingesehen und bearbeitet werden.
        </p>

        <ChangelogImage
          src={image20250315LineupEnabled}
          alt=""
          className="self-center"
        />

        <p>Bei neuen Events ist die Aufstellung initial deaktiviert.</p>
      </>
    ),
  },

  {
    key: "2025-03-15-laufende-events",
    date: "2025-03-15",
    title: "Laufende Events",
    body: () => (
      <>
        <p>Aktuell laufende Events werden nun direkt im Dashboard gezeigt.</p>

        <p>
          Hierzu muss das Event ein eingetragenes Enddatum haben. FYI: Dies ist
          in Discord optional.
        </p>
      </>
    ),
  },

  {
    key: "2025-03-15-super-hornets",
    date: "2025-03-15",
    title: "Super Hornets",
    body: () => (
      <p>
        Die beiden Varianten der F7C-M Super Hornet Mk II wurden zu einer
        zusammengeführt.
      </p>
    ),
  },

  {
    key: "2025-03-09-gruppen-in-der-eventaufstellung",
    date: "2025-03-09",
    title: "Gruppen in der Eventaufstellung",
    body: () => (
      <>
        <p>Die Eventaufstellung kann nun in Gruppen unterteilt werden.</p>

        <ChangelogImage
          src={image20250309LineupGroups}
          alt=""
          className="self-center"
        />

        <p>
          Es kann bis zu vier Ebenen geben. In jeder Ebene ist eine beliebige
          Kombination aus weiteren Gruppen und Posten möglich.
        </p>

        <p>Zum Anlegen einer Kindgruppe, auf folgendes Plus-Icon klicken:</p>

        <ChangelogImage
          src={image20250309LineupCreateChild}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-03-08-rework-discord-synchronisation",
    date: "2025-03-08",
    title: "Rework: Discord-Synchronisation",
    body: () => (
      <p>
        Die Synchronisation mit Discord wurde erneut überarbeitet. Dies sollte
        die Synchronisation zuverlässiger machen.
      </p>
    ),
  },

  {
    key: "2025-03-08-fix-event-history",
    date: "2025-03-08",
    title: "Fix: Event-History",
    body: () => (
      <p>Die Seite mit vergangenen Events wird nun wieder korrekt angezeigt.</p>
    ),
  },

  {
    key: "2025-03-07-zusagen-im-dashboard",
    date: "2025-03-07",
    title: "Zusagen im Dashboard",
    body: () => (
      <p>
        Bei den Events auf dem Dashboard wird nun angezeigt, ob man selber
        zugesagt hat.
      </p>
    ),
  },

  {
    key: "2025-03-07-eigene-silc-transaktionen",
    date: "2025-03-07",
    title: "Eigene SILC-Transaktionen",
    body: () => (
      <p>
        Ein Klick auf die Kachel mit dem eigenen SILC-Kontostand im Dashboard
        führt nun zu einer Übersicht mit den SILC-Transaktionen zum eigenen
        SILC-Konto.
      </p>
    ),
  },

  {
    key: "2025-03-07-eigene-strafpunkte",
    date: "2025-03-07",
    title: "Eigene Strafpunkte",
    body: () => (
      <p>
        Ein Klick auf die Kachel mit den eigenen aktiven Strafpunkten im
        Dashboard führt nun zu einer Übersicht mit den eigenen Strafpunkten
        inkl. Begründung.
      </p>
    ),
  },

  {
    key: "2025-03-07-eventaufstellung-bearbeitung",
    date: "2025-03-07",
    title: "Eventaufstellung",
    body: () => (
      <p>
        Der Name eines Posten kann nun direkt bearbeitet werden ohne das Modal
        öffnen zu müssen. Dazu einfach auf den Namen klicken und im Anschluss
        mit Enter bestätigen.
      </p>
    ),
  },

  {
    key: "2025-03-07-silc-transaktion-erstellen",
    date: "2025-03-07",
    title: "SILC-Transaktion erstellen",
    body: () => (
      <p>
        Das Eingabefeld für die Internal IDs ist nun ein Mehrzeilen-Feld um die
        Eingabe zu vereinfachen. Pro Zeile muss eine Internal ID angegeben
        werden.
      </p>
    ),
  },

  {
    key: "2025-03-07-fix-eventaufstellung",
    date: "2025-03-07",
    title: "Fix: Eventaufstellung",
    body: () => (
      <p>
        Es wurde ein Fehler behoben, wenn ein Eventteilnehmer absagt, allerdings
        einem Posten zugeteilt war.
      </p>
    ),
  },

  {
    key: "2025-03-07-fix-discord-synchronisation",
    date: "2025-03-07",
    title: "Fix: Discord-Synchronisation",
    body: () => (
      <p>
        Es wurden Fehler in der Synchronisation mit Discord behoben. Teilnehmer
        an einem Event sollten nun zuverlässiger synchronisiert werden.
      </p>
    ),
  },

  {
    key: "2025-03-05-eventaufstellung-button",
    date: "2025-03-05",
    title: "Eventaufstellung",
    body: () => (
      <p>Es gibt nun einen Button um alle Positionen auf- oder zuzuklappen.</p>
    ),
  },

  {
    key: "2025-03-05-silc-übersicht",
    date: "2025-03-05",
    title: "SILC",
    body: () => (
      <p>
        In der SILC-Übersicht gibt es nun eine neue Spalte, welche die gesamt
        verdienten SILC pro Citizen anzeigt.
      </p>
    ),
  },

  {
    key: "2025-03-05-visuelle-optimierungen",
    date: "2025-03-05",
    title: "Visuelle Optimierungen",
    body: () => <p>Es wurden diverse visuelle Optimierungen vorgenommen.</p>,
  },

  {
    key: "2025-03-03-silc-auec-umrechnungskurs",
    date: "2025-03-03",
    title: "SILC: aUEC Umrechnungskurs",
    body: () => (
      <>
        <p>
          Im SILC-System kann nun ein Umrechnungskurs zu aUEC konfiguriert
          werden. Hierzu gibt es auch eine neue Berechtigung.
        </p>

        <p>
          Zudem wird in der Übersicht nun angezeigt wie viel SILC im Umlauf ist.
        </p>

        <ChangelogImage
          src={image20250303SilcAuecConversionRate}
          alt=""
          className="self-center"
        />

        <ChangelogImage
          src={image20250303SilcStatistics}
          alt=""
          className="self-center"
        />
      </>
    ),
  },

  {
    key: "2025-03-03-bug-silc-kontostände",
    date: "2025-03-03",
    title: "Bug: SILC-Kontostände",
    body: () => (
      <p>
        Es wurde ein Fehler behoben, welcher verhinderte, dass der
        SILC-Kontostand eines Citizen korrekt berechnet wird, wenn alle seine
        Transaktionen gelöscht wurden.
      </p>
    ),
  },

  {
    key: "2025-03-02-silc-mvp",
    date: "2025-03-02",
    title: "SILC MVP",
    body: () => (
      <>
        <p>Die erste Version des SILC-System ist nun implementiert.</p>

        <p>
          Citizen mit entsprechenden Berechtigungen können SILC an andere
          Citizen verteilen und die aktuellen Kontostände einsehen.
        </p>

        <p>
          Hierzu gibt es zwei neue Seiten: Übersicht und Transaktionen. In der
          Übersicht werden die aktuellen Kontostände aller Citizen aufgelistet.
          In den Transaktionen können chronologisch die einzelnen Transaktionen
          eingesehen werden.
        </p>

        <ChangelogImage
          src={image20250302SilcOverview}
          alt=""
          className="self-center"
        />

        <ChangelogImage
          src={image20250302SilcTransactions}
          alt=""
          className="self-center"
        />

        <p>In der Profilkachel können Citizen ihre eigenen SILC einsehen.</p>

        <ChangelogImage
          src={image20250302SilcDashboard}
          alt=""
          className="self-center"
        />

        <p>
          Die Berechtigungen, um auf die einzelnen Funktionen zugreifen zu
          können, werden zeitnahe verteilt.
        </p>
      </>
    ),
  },

  {
    key: "2025-02-28-eigene-strafpunkte-im-dashboard",
    date: "2025-02-28",
    title: "Eigene Strafpunkte im Dashboard",
    body: () => (
      <>
        <p>
          Im Profil auf dem Dashboard können nun die eigenen aktiven Strafpunkte
          eingesehen werden.
        </p>

        <p>
          Diese Funktion muss von der Leitung freigeschaltet werden, bevor sie
          sichtbar wird.
        </p>

        <ChangelogImage src={image20250228PenaltyPoints} alt="" />
      </>
    ),
  },

  {
    key: "2025-02-28-fix-eventaufstellung-dropdown",
    date: "2025-02-28",
    title: "Fix: Eventaufstellung",
    body: () => (
      <p>
        Wenn ein Posten kein Schiff vorraussetzt, werden die Teilnehmer nun auch
        hier korrekt im Dropdown einsortiert.
      </p>
    ),
  },

  {
    key: "2025-02-27-eventaufstellung-dropdown",
    date: "2025-02-27",
    title: "Eventaufstellung",
    body: () => (
      <>
        <p>
          Teilnehmer im Dropdown zur Zuordnung von Teilnehmern zu einem Posten,
          werden nun in den richtigen Abschnitt sortiert - je nachdem, ob sie
          die Anforderungen erfüllen oder nicht.
        </p>

        <ChangelogImage src={image20250227Dropdown} alt="" />
      </>
    ),
  },

  {
    key: "2025-02-27-fix-discord-verlinkung",
    date: "2025-02-27",
    title: "Fix: Discord-Verlinkung",
    body: () => (
      <p>
        Die Discord-Verlinkungen von Events im Dashboard führen nun wieder
        korrekt zu Discord.
      </p>
    ),
  },

  {
    key: "2025-02-25-abgesagte-events",
    date: "2025-02-25",
    title: "Abgesagte Events",
    body: () => (
      <p>
        Wenn in Discord ein Event abgesagt wird, wird dieses nun auch ins SAM
        synchronisiert. Hier gibt es nun die Möglichkeit sich vom SAM eine
        Benachrichtigung zuschicken zu lassen. Hierzu einfach auf die rote
        Glocke im Dashboard klicken.
      </p>
    ),
  },

  {
    key: "2025-02-25-vergangene-events",
    date: "2025-02-25",
    title: "Vergangene Events",
    body: () => (
      <>
        <p>
          Unter der Auflistung der anstehenden Events im Dashboard gibt es nun
          einen Link um sich vergangene Events anzeigen zu lassen.
        </p>

        <p>
          Diese Events sind nur bearbeitebar (z.B. Aufstellung) während diese
          noch nicht beendet sind. Hat das Event keine Endzeit eingetragen,
          gilt: Startzeit + vier Stunden.
        </p>

        <p>
          Es werden nur Events seit gestern angezeigt. Ältere Events werden
          nicht nachgetragen.
        </p>
      </>
    ),
  },

  {
    key: "2025-02-25-changelog",
    date: "2025-02-25",
    title: "Changelog",
    body: () => (
      <p>
        Es wurde ein Changelog implementiert. Hier werden zukünftig alle großen
        und kleinen Änderungen vom SAM kommuniziert.
      </p>
    ),
  },

  {
    key: "2025-02-24-discord-synchronisierung",
    date: "2025-02-24",
    title: "Discord-Synchronisierung",
    body: () => (
      <p>
        Die Synchronisation der Events zwischen Discord und SAM wurde
        überarbeitet. Die Synchronisierung läuft alle zwei Minuten. Es werden
        nur noch Teilnehmer angezeigt, welche einen Spynet-Eintrag haben. Die
        Überarbeitung behebt Probleme mit dem Rate Limiting von Discord. Zudem
        ist sie für zukünftige Features notwendig.
      </p>
    ),
  },

  {
    key: "2025-02-24-dokumente",
    date: "2025-02-24",
    title: "Dokumente",
    body: () => (
      <p>
        Das Akkordion auf der Dokumente-Seite wurde entfernt. Damit sind nun
        alle Dokumente direkt sichtbar.
      </p>
    ),
  },

  {
    key: "2025-02-24-bilder-lazy",
    date: "2025-02-24",
    title: "Bilder",
    body: () => (
      <p>
        Alle Bilder werden nun lazy geladen. Dies verbessert die Ladezeit der
        Seite.
      </p>
    ),
  },

  {
    key: "2025-02-24-fix-hersteller-logos",
    date: "2025-02-24",
    title: "Fix: Hersteller-Logos",
    body: () => (
      <p>
        Es wurde ein Fehler mit den Hersteller-Logos behoben. Diese werden nun
        wieder angezeigt.
      </p>
    ),
  },

  {
    key: "2025-02-23-neue-dokumente",
    date: "2025-02-23",
    title: "Neue Dokumente",
    body: () => (
      <p>
        Es wurden neue Dokumente für diverse Zertifikate hinzugefügt. Diese
        werden freigeschaltet, sobald diese vollständig sind.
      </p>
    ),
  },

  {
    key: "2025-02-23-bilder-caching",
    date: "2025-02-23",
    title: "Bilder",
    body: () => (
      <p>
        Das Caching von Bildern wurde angepasst. Dies verbessert die Ladezeit
        der Seite.
      </p>
    ),
  },

  {
    key: "2025-02-23-styling",
    date: "2025-02-23",
    title: "Styling",
    body: () => <p>Es wurden kleinere visuelle Optimierungen vorgenommen.</p>,
  },

  {
    key: "2025-02-22-teilnehmer-ohne-posten",
    date: "2025-02-22",
    title: "Teilnehmer ohne Posten",
    body: () => (
      <p>
        Die Eventaufstellung hat nun einen neuen Abschnitt, welche Teilnehmer
        auflistet, die noch keinem Posten zugeordnet sind. Diese Liste ist
        alphabetisch sortiert.
      </p>
    ),
  },

  {
    key: "2025-02-22-dashboard-events",
    date: "2025-02-22",
    title: "Dashboard-Events",
    body: () => (
      <p>
        Die Events auf dem Dashboard haben nun einen Link, welcher direkt zur
        Aufstellung führt. Dazu wurden kleinere visuelle Optimierungen
        vorgenommen.
      </p>
    ),
  },

  {
    key: "2025-02-22-bilder-svg",
    date: "2025-02-22",
    title: "Bilder",
    body: () => (
      <p>
        Die Einbindung von SVG-Bildern wurde überarbeitet. Dies verbessert die
        Ladezeit der Seite.
      </p>
    ),
  },

  {
    key: "2025-02-22-noreferrer",
    date: "2025-02-22",
    title: "noreferrer",
    body: () => (
      <p>
        Alle externen Links haben nun das Attribut{" "}
        <code>rel=&quot;noreferrer&quot;</code>. Dies verbessert den Datenschutz
        der Seite.
      </p>
    ),
  },

  {
    key: "2025-02-20-eventaufstellung-dropdown-alle",
    date: "2025-02-20",
    title: "Eventaufstellung",
    body: () => (
      <>
        <p>
          In dem Dropdown zur Zuordnung von Teilnehmer zu einem Posten werden
          nun alle Eventteilnehmer aufgelistet.
        </p>

        <p>
          Der Hinweis, dass der Teilnehmer nicht alle Anforderungen erfüllt,
          wird nun als Tooltip anstatt einem Modal dargestellt. Dies verbessert
          die Usability der Seite.
        </p>
      </>
    ),
  },

  {
    key: "2025-02-19-eventaufstellung-hinweise",
    date: "2025-02-19",
    title: "Eventaufstellung",
    body: () => (
      <>
        <p>
          Es wird nun ein Hinweis angezeigt, wenn der Teilnehmer nicht alle
          Anforderungen erfüllt.
        </p>

        <p>
          Es wurden diverse Tooltips hinzugefügt, welche das Anlegen von Posten
          erklären.
        </p>

        <p>
          Wenn ein Posten aufgeklappt wurde, wird dieses nun für den aktuellen
          Browser gespeichert.
        </p>

        <p>
          Beim Anlegen eines Postens gibt es nun einen Button &quot;Speichern
          und weiteren Posten erstellen&quot;. Dies erleichtert das Anlegen von
          vielen Posten.
        </p>
      </>
    ),
  },

  {
    key: "2025-02-18-eventaufstellung",
    date: "2025-02-18",
    title: "Eventaufstellung",
    body: () => (
      <>
        <p>
          Einem Event kann nun eine Aufstellung hinzugefügt werden. Die
          Aufstellung besteht aus Posten und Teilnehmern. Ein Teilnehmer kann
          sich für mehrere Posten bewerben. Vor Eventbeginn ordnet der
          Organisator die Teilnehmer den Posten zu.
        </p>

        <p>
          Die Aufstellung kann vom Eventorganisator (Discord) und Rängen mit der
          jeweiligen Berechtigung bearbeitet werden.
        </p>

        <p>
          Zukünftig können an die Posten Bedingungen (Schiff, Rang) geknüpft
          werden.
        </p>
      </>
    ),
  },

  {
    key: "2025-02-16-strafpunktesystem",
    date: "2025-02-16",
    title: "Strafpunktesystem",
    body: () => (
      <>
        <p>
          Die erste Version des Strafpunktesystems wurde implementiert. Benutzer
          mit entsprechender Berechtigung können Strafpunkte vergeben und haben
          eine Übersicht über alle aktiven Strafpunkte.
        </p>

        <p>
          Einem Strafpunkteeintrag kann eine Begründung und ein Ablaufdatum
          gegeben werden.
        </p>

        <p>
          Zukünftig sollen Benutzer ihre eigenen Strafpunkte einsehen können.
        </p>
      </>
    ),
  },

  {
    key: "2025-02-16-prefers-reduced-motion",
    date: "2025-02-16",
    title: "prefers-reduced-motion",
    body: () => (
      <p>
        Die flackernden Überschriften werden nun deaktiviert, wenn der Browser
        die prefers-reduced-motion-Einstellung aktiviert hat.
      </p>
    ),
  },

  {
    key: "2025-02-16-eventstandort",
    date: "2025-02-16",
    title: "Eventstandort",
    body: () => (
      <p>
        In den Eventdetails wird nun der eingetragene Standort aus Discord
        angezeigt.
      </p>
    ),
  },

  {
    key: "2025-02-16-flotte",
    date: "2025-02-16",
    title: "Flotte",
    body: () => (
      <p>
        Unter der Überschrift wird nun angezeigt wie viele Benutzer mind. ein
        Schiff eingetragen haben.
      </p>
    ),
  },
];
