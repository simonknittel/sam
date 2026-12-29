import { html } from "./html.js";
import { renderPage } from "./page.js";

export interface Message {
  readonly title: string;
  readonly text: string;
  readonly link?: { readonly label: string; readonly url: string };
}

export const renderMessagePage = ({ title, text, link }: Message) =>
  renderPage(
    title,
    html`<p>${text}</p>
      ${
        link
          ? html`<div class="actions">
              <a class="button" href="${link.url}">${link.label}</a>
            </div>`
          : ""
      }`,
  );
