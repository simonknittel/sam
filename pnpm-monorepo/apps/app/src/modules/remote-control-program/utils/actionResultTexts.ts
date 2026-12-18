import { ActionResult, ActionResultReason } from "@sam-monorepo/domain";

/**
 * The German texts of the results of the action requests and of their
 * reasons (see "Action lifecycle" of
 * `docs/architecture/remote-control-program/README.md`). The Game Telemetry
 * Inspector and the action log of the sharing popover show them.
 */

export const ACTION_RESULT_TEXTS: Readonly<Record<ActionResult, string>> = {
  [ActionResult.Applied]: "Ausgeführt",
  [ActionResult.Refused]: "Abgelehnt",
  [ActionResult.Unavailable]: "Nicht erreichbar",
  [ActionResult.Expired]: "Abgelaufen",
  [ActionResult.Failed]: "Fehlgeschlagen",
};

export const ACTION_RESULT_REASON_TEXTS: Readonly<
  Record<ActionResultReason, string>
> = {
  [ActionResultReason.ProgramTurnedOff]:
    "Remote Control Program ist abgeschaltet",
  [ActionResultReason.PermissionMissing]: "Keine Berechtigung",
  [ActionResultReason.NoValidGrant]: "Keine Aktionsfreigabe",
  [ActionResultReason.TooManyRequests]: "Zu viele Anfragen",
  [ActionResultReason.NoRuntime]:
    "Kein Desktop Companion online, der Aktionen erlaubt",
  [ActionResultReason.RelayUnavailable]: "Relay nicht erreichbar",
  [ActionResultReason.NoResult]: "Keine Antwort vom Desktop Companion",
  [ActionResultReason.ActionsOff]: "Aktionen im Desktop Companion aus",
  [ActionResultReason.NotInCatalog]: "Desktop Companion kennt die Aktion nicht",
  [ActionResultReason.GameNotConnected]:
    "Desktop Companion nicht mit dem Spiel verbunden",
  [ActionResultReason.PassphraseWrong]:
    "Passphrase im Desktop Companion falsch",
  [ActionResultReason.GameTelemetryOff]: "Game Telemetry im Spiel aus",
  [ActionResultReason.PassphraseMissing]:
    "Keine Passphrase im Desktop Companion",
  [ActionResultReason.TimeToLiveEnded]: "Kam zu spät beim Desktop Companion an",
  [ActionResultReason.GameNotAnswered]: "Keine Antwort vom Spiel",
  [ActionResultReason.ResponseNotValid]: "Ungültige Antwort vom Spiel",
  [ActionResultReason.UnknownAction]: "Spiel kennt die Aktion nicht",
  [ActionResultReason.ActionMapInactive]: "Im Spiel gerade nicht möglich",
  [ActionResultReason.RateLimited]: "Zu schnell hintereinander",
  [ActionResultReason.Failed]: "Vom Spiel abgelehnt",
  [ActionResultReason.HoldNotAllowed]: "Aktion kann nicht gehalten werden",
  [ActionResultReason.Filtered]: "Vom Spiel gefiltert",
};

const isKnownReason = (reason: string): reason is ActionResultReason =>
  Object.hasOwn(ACTION_RESULT_REASON_TEXTS, reason);

/**
 * The text of a reason. A runtime can send other reasons, for example
 * `status_<n>` for a status of the game without a name: they show as they
 * are.
 */
export const formatActionResultReason = (reason: string) =>
  isKnownReason(reason)
    ? ACTION_RESULT_REASON_TEXTS[reason]
    : `Unbekannter Grund (${reason})`;

/** For example "Abgelehnt: Aktionen im Desktop Companion aus" */
export const formatActionResult = (
  result: ActionResult,
  reason: string | null,
) =>
  reason === null
    ? ACTION_RESULT_TEXTS[result]
    : `${ACTION_RESULT_TEXTS[result]}: ${formatActionResultReason(reason)}`;
