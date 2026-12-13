import clsx from "clsx";
import type { ComponentPropsWithRef } from "react";
import { MdDragIndicator } from "react-icons/md";

interface Props extends Omit<
  ComponentPropsWithRef<"button">,
  "children" | "type" | "title" | "aria-label"
> {
  /** The accessible name and the tooltip, for example `"Name" verschieben` */
  readonly label: string;
  readonly iconClassName?: string;
}

/**
 * The handle of a drag and drop list. Give it the attributes and the listeners
 * of dnd-kit. dnd-kit sets `aria-pressed` during a drag and `aria-disabled`
 * while the list cannot move.
 *
 * Without `touch-none` a touch on the handle scrolls the page.
 */
export const DragHandle = ({
  label,
  className,
  iconClassName,
  ...props
}: Props) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={clsx(
      "flex cursor-grab touch-none items-center justify-center rounded-secondary text-neutral-500 outline-interaction-700 hover:text-interaction-500 focus-visible:text-interaction-500 focus-visible:outline-2 active:cursor-grabbing active:text-interaction-300 aria-disabled:cursor-wait aria-pressed:cursor-grabbing aria-pressed:text-interaction-300",
      className,
    )}
    {...props}
  >
    <MdDragIndicator className={iconClassName} aria-hidden />
  </button>
);
