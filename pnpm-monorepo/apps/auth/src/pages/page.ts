import { createHash } from "node:crypto";
import { Html, html } from "./html.js";
import { STYLE } from "./style.js";

/** Not in the template: the formatter would change the text, and thus its hash */
const STYLE_ELEMENT = new Html(`<style>${STYLE}</style>`);

const STYLE_HASH = createHash("sha256").update(STYLE).digest("base64");

interface PageHeaderOptions {
  /** The address of the client that gets the answer of the form */
  readonly redirectUri?: string;
}

/** The host of an `http` address, or the scheme of a native app */
const toFormActionSource = (redirectUri: string) => {
  const { protocol, origin } = new URL(redirectUri);

  return protocol === "https:" || protocol === "http:" ? origin : protocol;
};

export const createPageHeaders = ({ redirectUri }: PageHeaderOptions = {}) => ({
  "cache-control": "no-store",
  "content-security-policy": [
    "default-src 'none'",
    `style-src 'sha256-${STYLE_HASH}'`,
    "font-src 'self'",
    // The icons are in the style
    "img-src data:",
    // Browsers also check the redirect after the form, thus the address of
    // the client must be in the list
    `form-action 'self'${redirectUri ? ` ${toFormActionSource(redirectUri)}` : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
  ].join("; "),
  "content-type": "text/html; charset=utf-8",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
});

export const renderPage = (title: string, content: Html) =>
  html`<!doctype html>
    <html lang="de">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>${title} | SAM</title>
        ${STYLE_ELEMENT}
      </head>
      <body>
        <main>
          <h1>${title}</h1>
          <div class="box">${content}</div>
        </main>
      </body>
    </html>`.markup;
