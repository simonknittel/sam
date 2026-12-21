import type { DashboardWidgetSize } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "../../components/hud/hud.module.css";

interface Props {
  /** The name of the citizen, or ALL */
  readonly name: string;
  /** The design of the content, in cells */
  readonly size: DashboardWidgetSize;
  /** The values of the citizen are old */
  readonly isStale?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * The place of one citizen, or of the ALL keys. Its content scales so that
 * the design fits into the place, thus more citizens give smaller content in
 * the same arrangement.
 */
export const GroupSlot = ({
  name,
  size,
  isStale = false,
  className,
  children,
}: Props) => {
  const variables: Readonly<Record<`--hud-${string}`, number>> = {
    "--hud-slot-width": size.width,
    "--hud-slot-height": size.height,
  };

  return (
    <div
      role="group"
      aria-label={name}
      className={clsx(styles.slot, { [styles.stale]: isStale }, className)}
    >
      <div className={styles.slotContent} style={variables}>
        {children}
      </div>
    </div>
  );
};
