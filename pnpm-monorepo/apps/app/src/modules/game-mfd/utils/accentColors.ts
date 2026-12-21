import { DashboardAccentColor } from "@sam-monorepo/domain";

interface AccentTone {
  readonly chroma: number;
  readonly lightness: number;
}

export interface AccentColor extends AccentTone {
  readonly name: string;
  /**
   * With the chroma and the lightness, the parts of an `oklch()` color. The
   * hue and the chroma give all tones of the HUD.
   */
  readonly hue: number;
  /**
   * The tone of the values, the bars and the active keys. The color itself by
   * default.
   */
  readonly valueTone?: AccentTone;
}

export const ACCENT_COLORS: Readonly<
  Record<DashboardAccentColor, AccentColor>
> = {
  /**
   * The brand colors red, black and white. The values are white, because red
   * values look like a warning.
   */
  [DashboardAccentColor.Sinister]: {
    name: "Sinister",
    hue: 27,
    chroma: 0.19,
    lightness: 0.52,
    valueTone: { chroma: 0.015, lightness: 0.94 },
  },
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

/** The custom properties from which `hud.module.css` makes all tones */
export const getAccentColorVariables = (
  accentColor: DashboardAccentColor,
): Readonly<Record<`--hud-${string}`, number>> => {
  const accent = ACCENT_COLORS[accentColor];
  const valueTone = accent.valueTone ?? accent;

  return {
    "--hud-hue": accent.hue,
    "--hud-chroma": accent.chroma,
    "--hud-value-chroma": valueTone.chroma,
    "--hud-value-lightness": valueTone.lightness,
  };
};
