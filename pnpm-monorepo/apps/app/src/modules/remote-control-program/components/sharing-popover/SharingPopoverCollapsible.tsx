import {
  useId,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from "react";
import { FaChevronDown, FaChevronUp } from "react-icons/fa";

/** A link to the part opens it and scrolls it into view */
export interface SharingPopoverCollapsibleHandle {
  readonly reveal: () => void;
}

interface Props {
  readonly ref?: Ref<SharingPopoverCollapsibleHandle>;
  readonly heading: string;
  /** Next to the heading, for example what the closed part hides */
  readonly summary: string | null;
  readonly children: ReactNode;
}

/**
 * A part of a section of the sharing popover that the owner can open and
 * close. It is closed by default, and only the owner opens it: by a click on
 * it, or by a link to it.
 */
export const SharingPopoverCollapsible = ({
  ref,
  heading,
  summary,
  children,
}: Props) => {
  const contentId = useId();
  const [isExpanded, setIsExpanded] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useImperativeHandle(ref, () => ({
    reveal: () => {
      setIsExpanded(true);
      // After the content is in the page
      requestAnimationFrame(() =>
        rootRef.current?.scrollIntoView({ block: "nearest" }),
      );
    },
  }));

  return (
    <div ref={rootRef} className="rounded-secondary border border-white/10">
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={contentId}
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full cursor-pointer items-center gap-2 rounded-secondary px-3 py-2 text-left text-sm hover:bg-white/5 focus-visible:bg-white/5 active:bg-white/10"
      >
        <span className="flex-none">{heading}</span>

        <span
          className="ml-auto min-w-0 truncate text-neutral-500"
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

      {isExpanded && (
        <div
          id={contentId}
          className="flex flex-col gap-3 border-t border-white/10 p-3"
        >
          {children}
        </div>
      )}
    </div>
  );
};
