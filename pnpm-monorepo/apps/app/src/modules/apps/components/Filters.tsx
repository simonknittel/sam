"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Link } from "@/modules/common/components/Link";
import clsx from "clsx";
import type { MouseEvent } from "react";
import { getAppFilters } from "../utils/appFilters";
import type { AppLink } from "../utils/types";

interface Props {
  readonly className?: string;
  readonly appLinks: readonly AppLink[];
  readonly selectedTags?: string[];
  readonly setSelectedTags?: (tags: string[]) => void;
}

export const Filters = ({
  className,
  appLinks,
  selectedTags,
  setSelectedTags,
}: Props) => {
  const handleClick = (event: MouseEvent, filterKey: string) => {
    if (!setSelectedTags) return;
    event.preventDefault();
    setSelectedTags([filterKey]);
  };

  return (
    <div className={clsx("flex flex-wrap justify-center gap-2", className)}>
      {getAppFilters(appLinks).map(({ key, label }) => (
        <Button2
          as={Link}
          href={`/app/apps?tag=${key}`}
          variant={
            selectedTags?.includes(key)
              ? Button2Variant.Primary
              : Button2Variant.Secondary
          }
          key={key}
          replace
          onClick={(event) => handleClick(event, key)}
        >
          {label}
        </Button2>
      ))}
    </div>
  );
};
