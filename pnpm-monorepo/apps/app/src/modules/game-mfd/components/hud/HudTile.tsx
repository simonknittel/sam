import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  /** From 0 */
  readonly x: number;
  /** From 0 */
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly children: ReactNode;
}

/** One place in the grid of `HudPanel` */
export const HudTile = ({ x, y, width, height, children }: Props) => (
  <div
    className={styles.tile}
    style={{
      gridColumn: `${x + 1} / span ${width}`,
      gridRow: `${y + 1} / span ${height}`,
    }}
  >
    {children}
  </div>
);
