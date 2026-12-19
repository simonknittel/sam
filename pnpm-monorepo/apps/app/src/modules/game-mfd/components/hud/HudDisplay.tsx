import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  readonly title?: string | null;
  /** Replaces the content, for example "NO VEHICLE" */
  readonly emptyText?: string | null;
  /** For example "45 S" for an old value */
  readonly ageText?: string | null;
  readonly className?: string;
  readonly children?: ReactNode;
}

/** A tile that shows values. Its open corners differ from the frame of a key. */
export const HudDisplay = ({
  title,
  emptyText,
  ageText,
  className,
  children,
}: Props) => (
  <section className={styles.display}>
    {title && (
      <h2
        className={clsx(
          styles.label,
          "mb-1.5 truncate text-xs font-medium tracking-wider",
        )}
        title={title}
      >
        {title}
      </h2>
    )}

    {emptyText ? (
      <p
        className={clsx(
          styles.empty,
          "grid min-h-0 flex-1 place-items-center text-center text-lg font-medium tracking-widest text-(--hud-dim)",
        )}
      >
        {emptyText}
      </p>
    ) : (
      <div className={clsx("flex min-h-0 flex-1 flex-col", className)}>
        {children}
      </div>
    )}

    {ageText && (
      <span className="absolute top-2.5 right-2.5 bg-(--hud-ink) px-1 py-0.5 text-xs font-semibold text-(--hud-on-caution)">
        {ageText}
      </span>
    )}
  </section>
);
