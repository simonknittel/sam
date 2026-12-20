/** How urgent a value is. The HUD shows it as a color. */
export enum HudTone {
  Accent = "accent",
  /** Green, only for a rating (see `isRating` of the gauges) */
  Safe = "safe",
  /** Yellow */
  Caution = "caution",
  /** Orange, only for a rating */
  Alert = "alert",
  /** Red */
  Warning = "warning",
}
