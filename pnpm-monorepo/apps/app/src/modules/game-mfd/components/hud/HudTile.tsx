import { getAccentColorVariables } from "@/modules/game-mfd/utils/accentColors";
import type { DashboardAccentColor } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  /** From 0 */
  readonly x: number;
  /** From 0 */
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Undefined: the color of the panel */
  readonly accentColor?: DashboardAccentColor;
  readonly children: ReactNode;
}

/** One place in the grid of `HudPanel` */
export const HudTile = ({
  x,
  y,
  width,
  height,
  accentColor,
  children,
}: Props) => (
  <div
    className={styles.tile}
    style={{
      ...(accentColor && getAccentColorVariables(accentColor)),
      gridColumn: `${x + 1} / span ${width}`,
      gridRow: `${y + 1} / span ${height}`,
    }}
  >
    {children}
  </div>
);
