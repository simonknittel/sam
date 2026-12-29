import { OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import type { ToolCatalogEntry, ToolCatalogGroup } from "@sam-monorepo/mcp";
import { html, type Html } from "./html.js";
import { renderPage } from "./page.js";

export enum ConsentDecision {
  Allow = "allow",
  Deny = "deny",
}

export enum ConsentField {
  Decision = "decision",
  CustomName = "custom_name",
  /** One value for each checked box */
  EnabledGroups = "enabled_groups",
  EnabledTools = "enabled_tools",
}

export interface ConsentPageOptions {
  readonly action: string;
  /** The client gives its name itself, thus the host is also on the page */
  readonly clientName: string;
  /** Null for the desktop companion, which SAM knows */
  readonly clientHost: string | null;
  readonly redirectUri: string;
  readonly userName: string;
  /** The own fields of an MCP client or of the desktop companion */
  readonly content: Html;
}

/** The host, or the scheme of a native app without a host */
const getRedirectTarget = (redirectUri: string) => {
  const url = new URL(redirectUri);

  return url.host || url.protocol;
};

const formatToolCount = (count: number) =>
  count === 1 ? "1 Tool" : `${count.toString()} Tools`;

const renderTool = ({ name, title, description }: ToolCatalogEntry) =>
  html`<li class="tool">
    <label>
      <input
        type="checkbox"
        name="${ConsentField.EnabledTools}"
        value="${name}"
        checked
      />
      ${title}
    </label>
    <button
      type="button"
      class="info"
      popovertarget="description_${name}"
      aria-label="Beschreibung: ${title}"
    ></button>
    <div id="description_${name}" class="popover" popover>${description}</div>
  </li>`;

/** The box of a group turns off all its tools, without a script */
const renderGroup = ({ group, title, tools }: ToolCatalogGroup) =>
  html`<div class="group">
    <input
      type="checkbox"
      name="${ConsentField.EnabledGroups}"
      value="${group}"
      aria-label="Alle Tools: ${title}"
      checked
    />
    <details>
      <summary>
        ${title} <span class="muted">${formatToolCount(tools.length)}</span>
      </summary>
      <ul class="tools">
        ${tools.map(renderTool)}
      </ul>
    </details>
  </div>`;

const countTools = (toolGroups: readonly ToolCatalogGroup[]) =>
  toolGroups.reduce((count, { tools }) => count + tools.length, 0);

export const renderMcpConsent = (
  clientName: string,
  toolGroups: readonly ToolCatalogGroup[],
) =>
  html`<label class="field">
      Name (optional)
      <input
        name="${ConsentField.CustomName}"
        maxlength="${OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH.toString()}"
        autocomplete="off"
        placeholder="${clientName}"
      />
    </label>
    <div class="stack">
      <details>
        <summary>
          Tools
          <span class="muted">${formatToolCount(countTools(toolGroups))}</span>
        </summary>
        <div class="groups">${toolGroups.map(renderGroup)}</div>
      </details>
      <p class="muted">
        Am Anfang sind alle Tools ausgewählt. Die Anwendung kann nur die
        ausgewählten Tools nutzen. Du kannst die Auswahl später in SAM in der
        App KI-Agenten ändern.
      </p>
    </div>`;

export const DESKTOP_COMPANION_CONSENT = html`<div class="note">
  <p>Mit deiner Erlaubnis kann der Desktop Companion:</p>
  <ul>
    <li>sich mit dem Remote Control Program verbinden</li>
    <li>Daten hochladen, die du im SAM Desktop Companion einschaltest</li>
  </ul>
  <p class="muted">
    Die Anmeldung kannst du jederzeit in SAM im Remote Control Program beenden.
  </p>
</div>`;

export const renderConsentPage = ({
  action,
  clientName,
  clientHost,
  redirectUri,
  userName,
  content,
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
        ${content}
        <p class="muted">
          Du bist als ${userName} angemeldet und wirst danach zu
          ${getRedirectTarget(redirectUri)} weitergeleitet.
        </p>
        <div class="actions reversed">
          ${
            // The first button, because the Enter key in the name field uses it
            html`<button
              class="button allow"
              name="${ConsentField.Decision}"
              value="${ConsentDecision.Allow}"
            >
              Erlauben
            </button>`
          }
          <button
            class="button secondary deny"
            name="${ConsentField.Decision}"
            value="${ConsentDecision.Deny}"
          >
            Ablehnen
          </button>
        </div>
      </form>`,
  );
