/**
 * New flags should also be added to the unleash-bootstrap service in
 * compose.yml so the local Unleash container creates them on startup. The
 * flag of the Remote Control Program is `RemoteControlProgramUnleashFlag` of
 * the `domain` package (see `getRemoteControlProgramUnleashFlag()`).
 */
export enum UNLEASH_FLAG {
  EnableCareBearShooter = "EnableCareBearShooter",
  DisableRoleNameSuggestions = "DisableRoleNameSuggestions",
  CrashLogAnalyzer = "CrashLogAnalyzer",
  /** Stops the MCP endpoint, the OAuth endpoints and the consent page. */
  DisableMcpServer = "DisableMcpServer",
  /** Stops the use of the language model of the search. The exact hits stay. */
  DisableSearchByMeaning = "DisableSearchByMeaning",
  /**
   * The soft launch of the desktop companion: shows its download in the
   * sharing popover only to the targeted users (decision 59 of
   * docs/architecture/remote-control-program/README.md)
   */
  EnableDesktopCompanionDownload = "EnableDesktopCompanionDownload",
}
