"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useFilterTransition } from "@/modules/common/components/layouts/SidebarLayout/FilterTransition";
import clsx from "clsx";
import { useTopLoader } from "nextjs-toploader";
import { useQueryStates } from "nuqs";
import { useEffect } from "react";
import { FaChevronLeft, FaChevronRight } from "react-icons/fa";
import {
  CursorDirection,
  cursorPaginationParsers,
} from "./cursorPaginationParsers";

interface Props {
  readonly className?: string;
  readonly nextCursor: string | null;
  readonly prevCursor: string | null;
}

/**
 * The buttons stay disabled while a filter or a page loads: until the server
 * render arrives, the cursors belong to the old filter or sort order.
 */
export const CursorPaginationControls = ({
  className,
  nextCursor,
  prevCursor,
}: Props) => {
  const [isLoading, startTransition] = useFilterTransition();

  const [, setPagination] = useQueryStates(cursorPaginationParsers, {
    shallow: false,
    startTransition,
    history: "push",
  });

  const loader = useTopLoader();

  useEffect(() => {
    if (isLoading) {
      loader.start();
    }
  }, [loader, isLoading]);

  if (!nextCursor && !prevCursor) return null;

  return (
    <div className={clsx("flex items-center justify-center gap-2", className)}>
      <Button2
        type="button"
        variant={Button2Variant.Secondary}
        disabled={!prevCursor || isLoading}
        onClick={() =>
          void setPagination({
            cursor: prevCursor,
            direction: CursorDirection.Prev,
          })
        }
      >
        <FaChevronLeft />
        Zurück
      </Button2>

      <Button2
        type="button"
        variant={Button2Variant.Secondary}
        disabled={!nextCursor || isLoading}
        onClick={() =>
          void setPagination({
            cursor: nextCursor,
            direction: CursorDirection.Next,
          })
        }
      >
        Weiter
        <FaChevronRight />
      </Button2>
    </div>
  );
};
