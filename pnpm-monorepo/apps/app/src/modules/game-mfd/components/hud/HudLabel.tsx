import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  readonly className?: string;
  readonly children: ReactNode;
}

export const HudLabel = ({ className = "text-sm", children }: Props) => (
  <span className={clsx(styles.label, className)}>{children}</span>
);
