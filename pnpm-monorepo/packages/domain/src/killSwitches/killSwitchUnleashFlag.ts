/**
 * The Unleash flags that more than one host reads. Each is a kill switch: when
 * the flag is on, the feature is off. Without a value of the flag (no Unleash
 * in the stack, or Unleash is not available), the feature stays on.
 *
 * Each flag is also in the flag list of the Unleash bootstrap in
 * `compose.yml`. A flag of only one host is in that host, for example
 * `UNLEASH_FLAG` of the Next.js app.
 */
export enum KillSwitchUnleashFlag {
  /** Stops the MCP endpoint, its OAuth endpoints and the consent page */
  DisableMcpServer = "DisableMcpServer",
  /** Stops the use of the language model of the search. The exact hits stay. */
  DisableSearchByMeaning = "DisableSearchByMeaning",
  /**
   * Stops the full Remote Control Program (see "Switches" of
   * `docs/architecture/remote-control-program/README.md`): the relay service
   * refuses and closes the connections of the runtimes, and the consumers read
   * no data. The app and the relay service read it without the context of a
   * user, thus a strategy can only select an app name (for example the app of
   * one Playwright worker).
   */
  DisableRemoteControlProgram = "DisableRemoteControlProgram",
}
