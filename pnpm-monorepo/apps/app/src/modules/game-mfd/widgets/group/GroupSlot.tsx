import type { DashboardWidgetSize } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "../../components/hud/hud.module.css";
import {
  getGroupSlotName,
  GroupEntryRuntime,
  isGroupSlotStale,
  type GroupSlotItem,
} from "./GroupEntry";

interface Props {
  readonly item: GroupSlotItem;
  /** The design of the content, in cells */
  readonly size: DashboardWidgetSize;
  readonly className?: string;
  readonly children: ReactNode;
}

/**
 * The place of one citizen, or of the ALL keys. Its content scales so that
 * the design fits into the place, thus more citizens give smaller content in
 * the same arrangement.
 */
export const GroupSlot = ({ item, size, className, children }: Props) => {
  const variables: Readonly<Record<`--hud-${string}`, number>> = {
    "--hud-slot-width": size.width,
    "--hud-slot-height": size.height,
  };

  return (
    <div
      role="group"
      aria-label={getGroupSlotName(item)}
      className={clsx(
        styles.slot,
        { [styles.stale]: isGroupSlotStale(item) },
        className,
      )}
    >
      <div className={styles.slotContent} style={variables}>
        <GroupEntryRuntime item={item}>{children}</GroupEntryRuntime>
      </div>
    </div>
  );
};
