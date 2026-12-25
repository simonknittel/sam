import clsx from "clsx";
import type { ComponentProps } from "react";

interface Props extends Omit<ComponentProps<"button">, "className"> {
  readonly isPressed: boolean;
}

/** Limits a list to one value. A second click removes the limit. */
export const FilterChip = ({ isPressed, ...props }: Props) => {
  return (
    <button
      type="button"
      {...props}
      aria-pressed={isPressed}
      className={clsx(
        "inline-flex min-h-7 flex-none cursor-pointer items-center gap-1 rounded-secondary border px-2 py-0.5 text-left font-mono text-xs outline-offset-2 outline-interaction-700 focus-visible:outline-2",
        {
          "border-white/20 hover:border-white/40 hover:bg-white/10 active:bg-white/20":
            !isPressed,
          "border-interaction-500 bg-interaction-500/20 text-interaction-300 hover:bg-interaction-500/30 active:bg-interaction-500/10":
            isPressed,
        },
      )}
    />
  );
};
