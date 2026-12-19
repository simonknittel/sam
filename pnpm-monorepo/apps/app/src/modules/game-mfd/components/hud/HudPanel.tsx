import { ACCENT_COLORS } from "@/modules/game-mfd/utils/accentColors";
import { HUD_FONT_CLASS_NAME } from "@/modules/game-mfd/utils/hudFont";
import { TILE_MARGINS } from "@/modules/game-mfd/utils/tileMargins";
import type {
  DashboardAccentColor,
  DashboardSpacing,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  readonly columns: number;
  readonly rows: number;
  readonly accentColor: DashboardAccentColor;
  readonly spacing: DashboardSpacing;
  /** The values are old: the whole panel loses its colors */
  readonly isStale?: boolean;
  readonly className?: string;
  /** `HudTile` elements */
  readonly children?: ReactNode;
  /** Above the panel, for example a banner */
  readonly overlay?: ReactNode;
}

/**
 * The grid of the HUD. It fills its parent, which needs a size, and scales
 * its square cells so that all columns and rows are visible. All sizes in it
 * follow the size of a cell, also the Tailwind utilities (see
 * `hud.module.css`).
 */
export const HudPanel = ({
  columns,
  rows,
  accentColor,
  spacing,
  isStale = false,
  className,
  children,
  overlay,
}: Props) => {
  const { hue, chroma, lightness } = ACCENT_COLORS[accentColor];

  const variables: Readonly<Record<`--hud-${string}`, number>> = {
    "--hud-hue": hue,
    "--hud-chroma": chroma,
    "--hud-lightness": lightness,
    "--hud-columns": columns,
    "--hud-rows": rows,
    "--hud-margin": TILE_MARGINS[spacing],
  };

  return (
    <div
      className={clsx(
        styles.stage,
        HUD_FONT_CLASS_NAME,
        "relative grid size-full place-items-center overflow-hidden",
        className,
      )}
      style={variables}
    >
      <div className={clsx(styles.panel, { [styles.stale]: isStale })}>
        {children}
      </div>

      {overlay}
    </div>
  );
};
