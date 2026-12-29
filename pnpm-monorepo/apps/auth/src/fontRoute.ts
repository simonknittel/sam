import type { FastifyInstance } from "fastify";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { FONT_PATH } from "./paths.js";

const FONT_FILE =
  "@fontsource-variable/roboto-mono/files/roboto-mono-latin-wght-normal.woff2";

/** The font of the headings and the buttons of SAM */
export const registerFontRoute = async (server: FastifyInstance) => {
  const font = await readFile(
    createRequire(import.meta.url).resolve(FONT_FILE),
  );

  server.get(FONT_PATH, async (_request, reply) =>
    reply
      .headers({
        "cache-control": "public, max-age=604800",
        "content-type": "font/woff2",
        "x-content-type-options": "nosniff",
      })
      .send(font),
  );
};
