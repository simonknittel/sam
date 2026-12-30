import {
  DiscordSignInRefusal,
  OAuthAccessRefusal,
  OAuthResource,
} from "@sam-monorepo/application";
import type { Message } from "./messagePage.js";

const SIGN_IN_FAILED = "Anmeldung fehlgeschlagen";
const CONNECTION_FAILED = "Verbindung fehlgeschlagen";

const toRetryLink = (url: string) => ({ label: "Erneut versuchen", url });

const toSamLink = (samUrl: string) => ({ label: "Zu SAM", url: samUrl });

export const EXPIRED_MESSAGE: Message = {
  title: SIGN_IN_FAILED,
  text: "Die Anmeldung ist abgelaufen oder wurde in einem anderen Browser gestartet. Starte die Verbindung in deiner Anwendung erneut.",
};

export const UNEXPECTED_ERROR_MESSAGE: Message = {
  title: "Es ist ein Fehler aufgetreten",
  text: "Versuche es erneut oder wende dich an einen Admin, wenn der Fehler bleibt.",
};

export const createCancelledMessage = (retryUrl: string): Message => ({
  title: "Anmeldung abgebrochen",
  text: "Du hast die Anmeldung bei Discord abgebrochen.",
  link: toRetryLink(retryUrl),
});

export const createDiscordFailedMessage = (retryUrl: string): Message => ({
  title: SIGN_IN_FAILED,
  text: "Discord hat die Anmeldung nicht bestätigt oder ist gerade nicht erreichbar.",
  link: toRetryLink(retryUrl),
});

export const createUnknownUserMessage = (samUrl: string): Message => ({
  title: "Noch kein SAM-Account",
  text: "Melde dich zuerst bei SAM an. Danach kannst du die Verbindung in deiner Anwendung erneut starten.",
  link: toSamLink(samUrl),
});

export const createSignInRefusalMessage = (
  refusal: DiscordSignInRefusal,
  retryUrl: string,
): Message => {
  switch (refusal) {
    case DiscordSignInRefusal.UserBanned:
      return { title: SIGN_IN_FAILED, text: "Dein Account wurde gesperrt." };
    case DiscordSignInRefusal.NotGuildMember:
      return {
        title: SIGN_IN_FAILED,
        text: "Dieser Discord-Account ist kein Mitglied unseres Discord-Servers. Prüfe, ob du im Browser mit dem richtigen Discord-Account angemeldet bist.",
        link: toRetryLink(retryUrl),
      };
    case DiscordSignInRefusal.DiscordEmailMissing:
      return {
        title: SIGN_IN_FAILED,
        text: "Dein Discord-Account hat keine E-Mail-Adresse. Hinterlege eine in Discord und melde dich erneut an.",
        link: toRetryLink(retryUrl),
      };
    case DiscordSignInRefusal.DiscordUnavailable:
      return createDiscordFailedMessage(retryUrl);
    default:
      throw new Error(`Unknown refusal: ${refusal satisfies never}`);
  }
};

const PERMISSION_MISSING_TEXTS: Readonly<Record<OAuthResource, string>> = {
  [OAuthResource.Mcp]:
    "Du hast keine Berechtigung, den MCP-Server zu nutzen. Frage einen Admin nach der Berechtigung „MCP-Server nutzen“.",
  [OAuthResource.RemoteControlProgram]:
    "Du hast keine Berechtigung, das Remote Control Program zu nutzen.",
};

export const createAccessRefusalMessage = (
  refusal: OAuthAccessRefusal,
  resource: OAuthResource,
  samUrl: string,
): Message => {
  switch (refusal) {
    case OAuthAccessRefusal.UserBanned:
      return { title: CONNECTION_FAILED, text: "Dein Account wurde gesperrt." };
    case OAuthAccessRefusal.EmailNotConfirmed:
      return {
        title: "E-Mail-Adresse bestätigen",
        text: "Bestätige zuerst deine E-Mail-Adresse in SAM. Danach kannst du die Verbindung in deiner Anwendung erneut starten.",
        link: toSamLink(samUrl),
      };
    case OAuthAccessRefusal.TwoFactorAuthenticationMissing:
      return {
        title: "Zwei-Faktor-Authentifizierung erforderlich",
        text: "Dein Account hat Berechtigungen, die besonders geschützt werden müssen. Aktiviere die Zwei-Faktor-Authentifizierung in Discord und starte danach die Verbindung in deiner Anwendung erneut.",
      };
    case OAuthAccessRefusal.ClearanceMissing:
      return {
        title: "Freigabe erforderlich",
        text: "Dein Account ist noch nicht für SAM freigeschaltet.",
        link: toSamLink(samUrl),
      };
    case OAuthAccessRefusal.PermissionMissing:
      return {
        title: CONNECTION_FAILED,
        text: PERMISSION_MISSING_TEXTS[resource],
      };
    default:
      throw new Error(`Unknown refusal: ${refusal satisfies never}`);
  }
};

const REQUEST_ERROR_TEXTS: Readonly<Record<string, string>> = {
  invalid_client:
    "Die Beschreibung der Anwendung konnte nicht geladen werden oder ist ungültig. Versuche es später erneut.",
  invalid_redirect_uri:
    "Die Anwendung hat eine Weiterleitungsadresse gesendet, die sie nicht registriert hat.",
  temporarily_unavailable: "Diese Verbindung ist zurzeit nicht verfügbar.",
};

/** For an error code of OAuth. The link gives the error to the client. */
export const createRequestErrorMessage = (
  errorCode: string,
  clientUrl?: string,
): Message => ({
  title: CONNECTION_FAILED,
  text:
    REQUEST_ERROR_TEXTS[errorCode] ?? "Die Anfrage der Anwendung ist ungültig.",
  ...(clientUrl && {
    link: { label: "Zurück zur Anwendung", url: clientUrl },
  }),
});
