"use client";

import type { Variant } from "@sam-monorepo/database/browser";
import clsx from "clsx";
import { useId } from "react";
import { FaBookOpen } from "react-icons/fa";
import { CreateVariantWikiPageButton } from "./CreateVariantWikiPageButton";
import { LinkVariantWikiPageButton } from "./LinkVariantWikiPageButton";

interface Props {
  readonly className?: string;
  readonly variant: Pick<Variant, "id" | "name">;
  readonly allowTopLevel: boolean;
}

export const VariantWikiPagePrompt = ({
  className,
  variant,
  allowTopLevel,
}: Props) => {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={clsx(
        className,
        "flex flex-col gap-4 rounded-primary bg-secondary p-4 sm:flex-row sm:items-center",
      )}
    >
      <FaBookOpen className="hidden shrink-0 text-2xl text-neutral-500 sm:block" />

      <div className="flex-1">
        <h2 id={headingId} className="font-bold">
          Diese Variante hat noch keine Wiki-Seite
        </h2>
        <p className="text-sm text-neutral-400">
          Verknüpfe eine bestehende Seite oder erstelle eine neue. Die Seite
          erscheint dann mit ihren Unterseiten hier auf der Variantenseite.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <LinkVariantWikiPageButton variantId={variant.id} />

        <CreateVariantWikiPageButton
          variant={variant}
          allowTopLevel={allowTopLevel}
        />
      </div>
    </section>
  );
};
