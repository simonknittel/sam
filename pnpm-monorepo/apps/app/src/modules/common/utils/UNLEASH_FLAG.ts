/**
 * New flags should also be added to the unleash-bootstrap service in
 * compose.yml so the local Unleash container creates them on startup. The
 * kill switches that other hosts also read are `KillSwitchUnleashFlag` of the
 * `domain` package.
 */
export enum UNLEASH_FLAG {
  EnableCareBearShooter = "EnableCareBearShooter",
  DisableRoleNameSuggestions = "DisableRoleNameSuggestions",
  CrashLogAnalyzer = "CrashLogAnalyzer",
  /** Stops the use of the language model of the search. The exact hits stay. */
  DisableSearchByMeaning = "DisableSearchByMeaning",
  /**
   * The soft launch of the desktop companion: shows its download in the
   * sharing popover only to the targeted users (decision 59 of
   * docs/architecture/remote-control-program/README.md)
   */
  EnableDesktopCompanionDownload = "EnableDesktopCompanionDownload",
}
