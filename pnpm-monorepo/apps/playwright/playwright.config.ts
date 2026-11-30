import { defineConfig } from "@playwright/test";
import { availableParallelism } from "node:os";
import { ACTION_FEEDBACK_TIMEOUT } from "./fixtures/interactions";

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  /**
   * Every worker runs its own stack (see README.md): about 2 GB of memory, and
   * the CPU for the app next to the browser. With more than half of the cores
   * as workers, the load makes tests fail.
   */
  workers:
    Number(process.env.PLAYWRIGHT_WORKERS) ||
    Math.max(2, Math.floor(availableParallelism() / 2)),
  /** The CI shards upload blob reports, and a last job merges them */
  reporter: process.env.CI ? [["blob"], ["line"]] : "html",

  globalSetup: "./setup/global-setup.ts",

  expect: { timeout: ACTION_FEEDBACK_TIMEOUT },

  build: {
    /**
     * Keep the workspace packages' compiled ESM out of Playwright's babel
     * transform: it chokes on their `export * as` re-exports (e.g. the
     * generated Prisma client). Whether these files resolve through an
     * injected node_modules copy (skipped implicitly) or a plain workspace
     * symlink depends on pnpm's dedupe heuristics, so exclude them
     * explicitly and let Node load them natively.
     */
    external: ["**/packages/*/dist/**"],
  },

  use: {
    trace: "on-first-retry",
    viewport: { width: 1280, height: 720 },
    // Without this, screenshots and text assertions catch elements
    // mid-animation, for example the Hero glitch.
    contextOptions: { reducedMotion: "reduce" },
  },

  projects: [
    {
      // Talks to the collab container over plain HTTP and must not share a
      // worker stack with tests whose websocket editing sessions' teardown
      // writes race the database reset (can deadlock the collab container).
      // Workers are never shared across projects, so this always runs on a
      // fresh stack.
      name: "collab-http",
      testMatch: /collab-replace\.spec\.ts/,
    },
    {
      name: "app",
      testIgnore: /collab-replace\.spec\.ts/,
    },
  ],
});
