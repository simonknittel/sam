import { DashboardAccentColor } from "@sam-monorepo/domain";

export interface AccentColor {
  readonly name: string;
  /** The parts of an `oklch()` color. The hue gives all tones of the HUD. */
  readonly hue: number;
  readonly chroma: number;
  readonly lightness: number;
}

export const ACCENT_COLORS: Readonly<
  Record<DashboardAccentColor, AccentColor>
> = {
  [DashboardAccentColor.Ice]: {
    name: "Ice",
    hue: 225,
    chroma: 0.03,
    lightness: 0.9,
  },
  [DashboardAccentColor.Ion]: {
    name: "Ion",
    hue: 205,
    chroma: 0.115,
    lightness: 0.83,
  },
  [DashboardAccentColor.Phosphor]: {
    name: "Phosphor",
    hue: 152,
    chroma: 0.15,
    lightness: 0.84,
  },
  [DashboardAccentColor.Amber]: {
    name: "Amber",
    hue: 72,
    chroma: 0.14,
    lightness: 0.82,
  },
  [DashboardAccentColor.Ember]: {
    name: "Ember",
    hue: 42,
    chroma: 0.16,
    lightness: 0.75,
  },
  [DashboardAccentColor.Violet]: {
    name: "Violet",
    hue: 300,
    chroma: 0.13,
    lightness: 0.78,
  },
};
