import clsx from "clsx";
import { useId, type ReactNode } from "react";

export enum TileVariant {
  Default = "default",
  Danger = "danger",
  Me = "me",
}

interface Props {
  readonly className?: string;
  readonly id?: string;
  /** Also the accessible name of the section */
  readonly heading?: ReactNode;
  readonly subheading?: ReactNode;
  readonly cta?: ReactNode;
  readonly children: ReactNode;
  readonly childrenClassName?: string;
  readonly variant?: TileVariant;
}

export const Tile = ({
  className,
  id,
  cta,
  heading,
  subheading,
  children,
  childrenClassName,
  variant = TileVariant.Default,
}: Props) => {
  const headingId = useId();

  return (
    <section
      id={id}
      aria-labelledby={heading ? headingId : undefined}
      className={clsx(
        "corners-primary",
        {
          /**
           * The fixed bar of the shell covers the top of the page, thus a
           * link stops below it (the offsets of the sticky `SidebarLayout`)
           */
          "scroll-mt-16 lg:scroll-mt-32": id,
          "bg-secondary": variant === TileVariant.Default,
          "tile-accent-surface": variant !== TileVariant.Default,
          "[--tile-accent-color:var(--color-red-500)]":
            variant === TileVariant.Danger,
          "[--tile-accent-color:var(--color-me)]": variant === TileVariant.Me,
        },
        className,
      )}
    >
      {(heading || cta) && (
        <div
          className={clsx("flex items-center justify-between border-b", {
            "border-white/5": variant === TileVariant.Default,
            "border-red-500/30": variant === TileVariant.Danger,
            "border-me/30": variant === TileVariant.Me,
          })}
        >
          <div className="flex-1 p-4">
            {heading && (
              <h2
                id={headingId}
                className={clsx("font-mono text-lg font-bold uppercase", {
                  "text-red-500": variant === TileVariant.Danger,
                  "text-me": variant === TileVariant.Me,
                })}
              >
                {heading}
              </h2>
            )}

            {subheading && (
              <p className="mt-1 text-sm text-neutral-500">{subheading}</p>
            )}
          </div>

          {cta && <div className="flex-initial pr-4">{cta}</div>}
        </div>
      )}

      <div className={clsx("p-4", childrenClassName)}>{children}</div>
    </section>
  );
};
