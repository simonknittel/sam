import { OAuthResource } from "@sam-monorepo/application";
import { OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import { html } from "./html.js";
import { renderPage } from "./page.js";

export enum ConsentDecision {
  Allow = "allow",
  Deny = "deny",
}

export interface ConsentPageOptions {
  readonly action: string;
  readonly resource: OAuthResource;
  /** The client gives its name itself, thus the host is also on the page */
  readonly clientName: string;
  /** Null for the desktop companion, which SAM knows */
  readonly clientHost: string | null;
  readonly redirectUri: string;
  readonly userName: string;
}

/** The host, or the scheme of a native app without a host */
const getRedirectTarget = (redirectUri: string) => {
  const url = new URL(redirectUri);

  return url.host || url.protocol;
};

const renderResource = (resource: OAuthResource, clientName: string) => {
  switch (resource) {
    case OAuthResource.Mcp:
      return html`<label>
          Name (optional)
          <input
            name="custom_name"
            maxlength="${OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH.toString()}"
            autocomplete="off"
            placeholder="${clientName}"
          />
        </label>
        <p class="muted">
          Nach dem Verbinden kann die Anwendung alle Tools nutzen. In SAM kannst
          du in der App KI-Agenten einzelne Tools ausschalten und die Verbindung
          trennen.
        </p>`;

    case OAuthResource.RemoteControlProgram:
      return html`<p>Mit deiner Erlaubnis kann der Desktop Companion:</p>
        <ul>
          <li>sich mit dem Remote Control Program verbinden</li>
          <li>Daten hochladen, die du im SAM Desktop Companion einschaltest</li>
        </ul>
        <p class="muted">
          Die Anmeldung kannst du jederzeit in SAM im Remote Control Program
          beenden.
        </p>`;

    default:
      throw new Error(`Unknown resource: ${resource satisfies never}`);
  }
};

/** The first button of the form, because the Enter key in the name field uses it */
const ALLOW_BUTTON = html`<button
  class="button"
  name="decision"
  value="${ConsentDecision.Allow}"
>
  Erlauben
</button>`;

export const renderConsentPage = ({
  action,
  resource,
  clientName,
  clientHost,
  redirectUri,
  userName,
}: ConsentPageOptions) =>
  renderPage(
    "Zugriff erlauben",
    html`<div>
        <p class="muted">
          Diese Anwendung möchte in deinem Namen auf SAM zugreifen:
        </p>
        <p class="name">${clientName}</p>
        ${clientHost ? html`<p>${clientHost}</p>` : ""}
      </div>
      <form method="post" action="${action}">
        ${renderResource(resource, clientName)}
        <p class="muted">
          Du bist als ${userName} angemeldet und wirst danach zu
          ${getRedirectTarget(redirectUri)} weitergeleitet.
        </p>
        <div class="actions reversed">
          ${ALLOW_BUTTON}
          <button
            class="button secondary"
            name="decision"
            value="${ConsentDecision.Deny}"
          >
            Ablehnen
          </button>
        </div>
      </form>`,
  );
