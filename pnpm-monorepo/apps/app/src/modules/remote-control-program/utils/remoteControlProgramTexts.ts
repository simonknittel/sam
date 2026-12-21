import { LIVE_WINDOW_HOURS } from "@sam-monorepo/domain";
import { ConsumerProblem } from "../consumer/consumerProblem";

/**
 * The texts of the Remote Control Program for the facts that the sharing
 * popover and the control UIs (for example the Log Analyzer) both tell. One
 * text for each fact, thus the user reads the same words in each place.
 */

/** For the guides of the apps that get their data only from the Game Telemetry */
export const DESKTOP_COMPANION_REQUIRED_TEXT =
  "Damit du diese App mit deinen eigenen Daten nutzen kannst, muss der SAM Desktop Companion heruntergeladen und aktiv sein.";

/** The browsers with the File System Access API that SAM supports */
export const SUPPORTED_BROWSERS_TEXT =
  "Das funktioniert nur am Computer mit Google Chrome, Microsoft Edge oder Opera GX, nicht mit Mozilla Firefox, Safari oder Brave.";

export const BROWSER_NOT_SUPPORTED_TEXT = `Dieser Browser wird nicht unterstützt. ${SUPPORTED_BROWSERS_TEXT}`;

/** The folders that the runtime reads (see `listLogFiles()` of the runtime package) */
export const SELECT_LOG_FOLDER_TEXT =
  "Wähle den Ordner „StarCitizen“ oder ein Environment wie „LIVE“.";

/** The selected log folder has no environment folder */
export const NO_ENVIRONMENT_FOLDER_TEXT = `Im ausgewählten Ordner sind keine Logs von Star Citizen. ${SELECT_LOG_FOLDER_TEXT}`;

/** The tab that runs the browser runtime does not answer this tab */
export const RUNTIME_TAB_NOT_ANSWERING_TEXT =
  "Ein anderer SAM-Tab reagiert nicht mehr. Schließe alle anderen SAM-Tabs, damit es hier weitergeht.";

/** The app has no relay service, for example a preview deployment */
export const NO_RELAY_TEXT =
  "In dieser Umgebung gibt es kein Relay. Es wird nichts hochgeladen oder geteilt, und du siehst nur deine eigenen Einträge aus diesem Browser.";

/**
 * SAM or the relay refused the access of the user: a permission is missing,
 * or the user is banned
 */
export const ACCESS_DENIED_TEXT =
  "Das Relay hat die Verbindung abgelehnt. Entweder fehlt dir die Berechtigung, oder dein Account ist gesperrt.";

/** The session of the browser ended, for example after a logout in a different tab */
export const SESSION_EXPIRED_TEXT =
  "Deine Anmeldung bei SAM ist abgelaufen. Melde dich neu an.";

/**
 * The text of a problem of a consumer client. `data` is what the control UI
 * reads from the relay, in the plural, for example "Live-Daten". With too many
 * consumers, the relay sends nothing to this consumer, thus the new data
 * arrive later.
 */
export const getConsumerProblemText = (
  problem: ConsumerProblem,
  data: string,
) => {
  switch (problem) {
    case ConsumerProblem.RequestFailed:
      return `Die ${data} konnten nicht geladen werden. Es wird gleich erneut versucht.`;
    case ConsumerProblem.TooManyConsumers:
      return `SAM ist in zu vielen Tabs geöffnet. In diesem Tab erscheinen neue ${data} deshalb verzögert. Schließe am besten ein paar Tabs.`;
    case ConsumerProblem.Forbidden:
      return `Du kannst die ${data} gerade nicht sehen. Entweder fehlt dir eine Berechtigung, oder das Remote Control Program ist derzeit abgeschaltet.`;
    case ConsumerProblem.SessionExpired:
      return SESSION_EXPIRED_TEXT;
    default:
      throw new Error(`Unknown consumer problem: ${problem satisfies never}`);
  }
};

/**
 * The three kinds of grants (see "Remote access layer" of
 * `docs/architecture/remote-control-program/README.md`). Admin mode does not replace a
 * grant.
 */
export const GRANT_KINDS_TEXT = `Deine Daten der letzten ${LIVE_WINDOW_HOURS} Stunden sieht nur, wem du eine Live-Freigabe gibst. Ältere Daten sieht nur, wem du eine Verlaufsfreigabe gibst. Ohne Freigabe siehst nur du deine Daten. Aktionen in deinem Spiel darf nur auslösen, wem du eine Aktionsfreigabe gibst.`;

/** The history is private by default */
export const PRIVATE_HISTORY_TEXT = `Ohne Verlaufsfreigabe sieht niemand außer dir deine Daten, die älter als ${LIVE_WINDOW_HOURS} Stunden sind.`;

/**
 * A history grant shows only the stored data. Only the game logs have an
 * upload of older entries: the gRPC interface gives no older data. The text
 * starts with "Sie", thus it follows a sentence about a history grant.
 */
export const HISTORY_UPLOADED_DATA_TEXT =
  "Sie zeigt aber nur Daten, die hochgeladen wurden, während eine Runtime lief. Ältere Game Logs kannst du unter „Ältere Game Logs hochladen“ nachträglich hochladen, die Daten der Game Telemetry nicht.";
