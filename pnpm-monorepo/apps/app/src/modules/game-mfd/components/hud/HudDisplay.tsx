import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "./hud.module.css";

interface Props {
  readonly title?: string | null;
  /** Replaces the content, for example "NO VEHICLE" */
  readonly emptyText?: string | null;
  /**
   * For example "45 S" for an old value, next to the title. Without a title,
   * the look of the whole panel tells it.
   */
  readonly ageText?: string | null;
  readonly children?: ReactNode;
}

/** A tile that shows values. Its open corners differ from the frame of a key. */
export const HudDisplay = ({ title, emptyText, ageText, children }: Props) => (
  <section className={styles.display}>
    {title && (
      <div className="mb-1.5 flex items-center justify-between gap-1.5">
        <h2
          className={clsx(
            styles.label,
            "min-w-0 truncate text-xs font-medium tracking-wider",
          )}
          title={title}
        >
          {title}
        </h2>

        {ageText && (
          <span className="shrink-0 bg-(--hud-ink) px-1 text-xs font-semibold text-(--hud-on-caution)">
            {ageText}
          </span>
        )}
      </div>
    )}

    {emptyText ? (
      <HudEmptyText>{emptyText}</HudEmptyText>
    ) : (
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    )}
  </section>
);

interface HudEmptyTextProps {
  readonly className?: string;
  readonly children: ReactNode;
}

/** For example "NO VEHICLE", in the place of the values */
export const HudEmptyText = ({
  className = "text-lg",
  children,
}: HudEmptyTextProps) => (
  <p
    className={clsx(
      styles.empty,
      "grid min-h-0 flex-1 place-items-center text-center font-medium tracking-widest text-(--hud-dim)",
      className,
    )}
  >
    {children}
  </p>
);
