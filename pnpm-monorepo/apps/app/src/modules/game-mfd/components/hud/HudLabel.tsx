import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  readonly className?: string;
  /** For a truncated text */
  readonly title?: string;
  readonly children: ReactNode;
}

export const HudLabel = ({ className = "text-sm", title, children }: Props) => (
  <span className={clsx(styles.label, className)} title={title}>
    {children}
  </span>
);
