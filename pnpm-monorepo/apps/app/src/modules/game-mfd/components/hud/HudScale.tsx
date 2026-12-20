import type { DashboardWidgetSize } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  /** The size of the tile, in cells of the page */
  readonly size: DashboardWidgetSize;
  /** The size for which the content is made */
  readonly designSize: DashboardWidgetSize;
  readonly children: ReactNode;
}

/**
 * Scales its content from the design size to the size of the tile, as much as
 * both sides allow. With other proportions, the content also gets the space
 * that is left on one side. It must not read the size of the tile, else it
 * looks different in each size.
 */
export const HudScale = ({ size, designSize, children }: Props) => {
  const variables: Readonly<Record<`--hud-${string}`, number>> = {
    "--hud-width": size.width,
    "--hud-height": size.height,
    "--hud-design-width": designSize.width,
    "--hud-design-height": designSize.height,
  };

  return (
    <div className={styles.scaled} style={variables}>
      {children}
    </div>
  );
};
