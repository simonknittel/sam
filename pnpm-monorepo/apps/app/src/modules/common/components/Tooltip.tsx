import * as RadixUiTooltip from "@radix-ui/react-tooltip"; // eslint-disable-line no-restricted-imports
import clsx from "clsx";
import type { ComponentProps, ReactNode } from "react";

interface TooltipProviderProps {
  readonly children: ReactNode;
}

export const TooltipProvider = ({ children }: TooltipProviderProps) => {
  return (
    <RadixUiTooltip.Provider delayDuration={0}>
      {children}
    </RadixUiTooltip.Provider>
  );
};

interface Props extends Omit<
  ComponentProps<typeof RadixUiTooltip.Trigger>,
  "children" | "asChild"
> {
  readonly contentClassName?: string;
  readonly triggerChildren: ReactNode;
  readonly children: ReactNode;
  /** Required whenever the trigger already is an interactive element */
  readonly asChild?: boolean;
  readonly side?: ComponentProps<typeof RadixUiTooltip.Content>["side"];
  readonly sideOffset?: number;
  readonly open?: boolean;
  /**
   * False for a trigger (with `asChild`) whose accessible name says the same
   * as the tooltip: then a screen reader does not read the words twice
   */
  readonly describesTrigger?: boolean;
}

export const Tooltip = ({
  className,
  contentClassName,
  triggerChildren,
  children,
  asChild,
  side,
  sideOffset = 5,
  open,
  describesTrigger = true,
  ...triggerProps
}: Props) => {
  return (
    <RadixUiTooltip.Root open={open}>
      <RadixUiTooltip.Trigger
        {...triggerProps}
        {...(asChild ? { asChild: true } : { type: "button" as const })}
        className={
          asChild
            ? className
            : clsx(
                "cursor-help font-mono text-brand-red-500 uppercase outline-offset-2 outline-interaction-700 hover:underline focus-visible:underline focus-visible:outline-2",
                className,
              )
        }
      >
        {describesTrigger ? (
          triggerChildren
        ) : (
          // Radix describes this wrapper, not the focusable element in it.
          // The focus and the pointer events of the element reach the wrapper.
          <span className="inline-flex">{triggerChildren}</span>
        )}
      </RadixUiTooltip.Trigger>

      <RadixUiTooltip.Content
        className={clsx(
          "max-w-80 rounded-secondary bg-neutral-600 p-2 text-sm leading-tight font-normal text-white select-none",
          contentClassName,
        )}
        side={side}
        sideOffset={sideOffset}
      >
        {children}
        <RadixUiTooltip.Arrow className="fill-neutral-600" />
      </RadixUiTooltip.Content>
    </RadixUiTooltip.Root>
  );
};
