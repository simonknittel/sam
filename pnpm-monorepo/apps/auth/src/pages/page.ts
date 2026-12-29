import { createHash } from "node:crypto";
import { Html, html } from "./html.js";

/**
 * The look of the login page of SAM and of the desktop companion. Only fonts
 * of the system, no script and no other file.
 */
const STYLE = `
:root{color-scheme:dark}
*{box-sizing:border-box}
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:2rem 1rem;background:radial-gradient(hsla(0,0%,100%,.03) 1px,transparent 0),radial-gradient(circle farthest-side at bottom center,hsl(0 69% 10%/1),#000);background-size:15px 15px,100% 100%;color:#f2f2f2;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;font-size:1rem;line-height:1.5}
main{width:100%;max-width:28rem;display:flex;flex-direction:column;gap:1rem}
h1{margin:0;font-family:ui-monospace,"Cascadia Mono",Consolas,monospace;font-size:1.25rem;text-align:center;text-transform:uppercase}
p,ul{margin:0}
ul{padding-left:1.25rem}
.tile{display:flex;flex-direction:column;gap:1rem;padding:1rem;border-radius:.5rem;background:hsl(0 0% 15%/.5)}
.name{font-size:1.5rem;font-weight:700;line-height:1.25;overflow-wrap:anywhere}
.muted{color:#a3a3a3;font-size:.875rem;overflow-wrap:anywhere}
form{display:flex;flex-direction:column;gap:1rem}
label{display:flex;flex-direction:column;gap:.25rem}
input:not([type=checkbox]){width:100%;padding:.5rem .75rem;border:1px solid #525252;border-radius:.25rem;background:#171717;color:inherit;font:inherit}
input[type=checkbox]{flex:none;width:1.25rem;height:1.25rem;margin:0;accent-color:#b92222;cursor:pointer}
.groups{padding:.5rem 0 .5rem 1rem}
.group{display:flex;align-items:flex-start;gap:.75rem;padding:.3rem 0}
.group>details{flex:1;min-width:0}
summary{cursor:pointer;font-weight:700}
summary:hover{color:#fff;text-decoration:underline}
summary .muted{font-weight:400}
.tools{list-style:none;margin:.75rem 0;padding:0;display:flex;flex-direction:column;gap:.75rem}
.tool{display:flex;align-items:center;gap:.5rem}
.tool>label{flex-direction:row;align-items:center;gap:.75rem;cursor:pointer}
.info{flex:none;width:1.5rem;height:1.5rem;padding:0;border:1px solid #737373;border-radius:50%;background:none;color:#a3a3a3;font:inherit;font-size:.75rem;font-weight:700;line-height:1;cursor:pointer}
.info:hover,.info:active{border-color:#fff;color:#fff}
.popover{max-width:min(22rem,calc(100vw - 2rem));padding:.75rem 1rem;border:1px solid #525252;border-radius:.5rem;background:#262626;color:inherit;font-size:.875rem;line-height:1.5}
/* Without it, the popover is in the center of the screen */
@supports (position-area:bottom){.popover{inset:auto;margin:.25rem 1rem;position-area:bottom;position-try-fallbacks:flip-block}}
.group:has(>input:not(:checked)) .tool>label{opacity:.4;pointer-events:none}
.actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.5rem}
/* The list of the tools can be longer than the screen */
form .actions{position:sticky;bottom:0;margin:0 -1rem -1rem;padding:1rem;border-radius:0 0 .5rem .5rem;background:#1c1313}
.reversed{flex-direction:row-reverse;justify-content:flex-start}
.button{padding:.5rem 1.25rem;border:1px solid #b92222;border-radius:.25rem;background:#b92222;color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}
.button:hover{background:#d13333}
.button:active{background:#8f1a1a}
.secondary{border-color:#737373;background:transparent}
.secondary:hover{background:#262626}
.secondary:active{background:#404040}
:focus-visible{outline:2px solid #fff;outline-offset:2px}
`;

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
          <div class="tile">${content}</div>
        </main>
      </body>
    </html>`.markup;
