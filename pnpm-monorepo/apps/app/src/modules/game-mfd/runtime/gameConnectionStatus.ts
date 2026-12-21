export enum GameConnectionStatus {
  Loading = "loading",
  Live = "live",
  /** All values are old: the game or the desktop companion stopped */
  Stale = "stale",
  /** The game runs, but the player is in the main menu or in a loading screen */
  NotInUniverse = "not_in_universe",
  /** The relay has no values */
  NoData = "no_data",
}
