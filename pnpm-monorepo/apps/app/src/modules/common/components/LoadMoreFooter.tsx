import clsx from "clsx";
import type { ReactNode } from "react";
import { AsciiSpinner } from "./AsciiSpinner";
import { Button2, Button2Variant } from "./Button2";

interface Props {
  readonly className?: string;
  /** While the next entries load */
  readonly isLoading?: boolean;
  readonly onLoadMore: () => void;
  readonly children?: ReactNode;
}

/** The end of a list that loads its next entries on demand */
export const LoadMoreFooter = ({
  className,
  isLoading = false,
  onLoadMore,
  children = "Mehr laden",
}: Props) => (
  <div className={clsx("flex justify-center", className)}>
    <Button2
      type="button"
      variant={Button2Variant.Secondary}
      onClick={onLoadMore}
      disabled={isLoading}
    >
      {isLoading ? (
        <>
          <AsciiSpinner />
          Wird geladen …
        </>
      ) : (
        children
      )}
    </Button2>
  </div>
);
