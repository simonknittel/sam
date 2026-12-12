"use client";

import clsx from "clsx";
import {
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";

/** A link to the collapsible opens it and scrolls it into view */
export interface CollapsibleHandle {
  readonly reveal: () => void;
}

export enum CollapsibleVariant {
  /** A section of its own, with a heading, for example in a modal */
  Section = "section",
  /** A part of a section, for example in a popover */
  Part = "part",
}

interface Props {
  readonly ref?: Ref<CollapsibleHandle>;
  readonly className?: string;
  readonly variant?: CollapsibleVariant;
  readonly heading: string;
  /** Next to the heading, for example what the closed collapsible hides */
  readonly summary?: string | null;
  readonly defaultExpanded?: boolean;
  readonly children: ReactNode;
}

/**
 * The content stays in the page while the collapsible is closed: the inputs
 * of a closed collapsible are still part of the submission of its form.
 */
export const Collapsible = ({
  ref,
  className,
  variant = CollapsibleVariant.Part,
  heading,
  summary,
  defaultExpanded = false,
  children,
}: Props) => {
  const contentId = useId();
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const rootRef = useRef<HTMLElement | null>(null);
  const setRoot = (element: HTMLElement | null) => {
    rootRef.current = element;
  };

  useImperativeHandle(ref, () => ({
    reveal: () => {
      setIsExpanded(true);
      // After the content is visible
      requestAnimationFrame(() =>
        rootRef.current?.scrollIntoView({ block: "nearest" }),
      );
    },
  }));

  const isSection = variant === CollapsibleVariant.Section;
  const Root = isSection ? "section" : "div";

  const toggle = (
    <button
      type="button"
      aria-expanded={isExpanded}
      aria-controls={contentId}
      onClick={() => setIsExpanded(!isExpanded)}
      className={clsx(
        "flex w-full cursor-pointer items-center gap-2 rounded-secondary bg-white/5 text-left hover:bg-white/10 focus-visible:bg-white/10 active:bg-white/15",
        {
          "px-4 py-3 font-mono text-lg font-bold uppercase": isSection,
          "px-3 py-2 text-sm": !isSection,
          // The content continues below the header
          "rounded-b-none": isExpanded,
        },
      )}
    >
      <span className="flex-none">{heading}</span>

      <span
        className="ml-auto min-w-0 truncate text-sm font-normal text-neutral-500 normal-case"
        title={summary ?? undefined}
      >
        {summary}
      </span>

      {isExpanded ? (
        <FaChevronUp aria-hidden className="flex-none text-neutral-500" />
      ) : (
        <FaChevronDown aria-hidden className="flex-none text-neutral-500" />
      )}
    </button>
  );

  return (
    <Root
      ref={setRoot}
      className={clsx("rounded-secondary border border-white/5", className)}
    >
      {isSection ? <h3>{toggle}</h3> : toggle}

      <div
        id={contentId}
        hidden={!isExpanded}
        className={clsx("flex flex-col gap-3 border-t border-white/5", {
          "p-4": isSection,
          "p-3": !isSection,
        })}
      >
        {children}
      </div>
    </Root>
  );
};
