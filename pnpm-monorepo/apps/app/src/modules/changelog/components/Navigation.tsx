import { getChangelogQuarters } from "@/modules/changelog/queries/getChangelogQuarters";
import { formatQuarterLabel } from "@/modules/changelog/utils/quarter";
import { Link } from "@/modules/common/components/Link";
import clsx from "clsx";
import type { Route } from "next";
import type { ReactNode } from "react";

interface Props {
  readonly className?: string;
  readonly activeHref: Route;
}

export const Navigation = async ({ className, activeHref }: Props) => {
  const quarters = await getChangelogQuarters();

  const quartersByYear = Map.groupBy(quarters, (quarter) => quarter.year);

  return (
    <nav
      aria-label="Zeitraum"
      className={clsx("flex flex-col gap-2", className)}
    >
      <div className="flex items-center gap-2">
        <span className="w-10" />

        <NavigationLink
          href="/app/changelog/neu"
          activeHref={activeHref}
          ariaLabel="Neue Einträge"
        >
          Neu
        </NavigationLink>
      </div>

      {[...quartersByYear].map(([year, quartersOfYear]) => (
        <div className="flex items-center gap-2" key={year}>
          <span className="w-10 font-mono text-sm font-bold text-white/40">
            {year}
          </span>

          {quartersOfYear.map((quarter) => (
            <NavigationLink
              key={quarter.slug}
              href={`/app/changelog/${quarter.slug}`}
              activeHref={activeHref}
              ariaLabel={`${formatQuarterLabel(quarter.quarter)} ${year}`}
            >
              {formatQuarterLabel(quarter.quarter)}
            </NavigationLink>
          ))}
        </div>
      ))}
    </nav>
  );
};

interface NavigationLinkProps {
  readonly href: Route;
  readonly activeHref: Route;
  readonly ariaLabel: string;
  readonly children: ReactNode;
}

const NavigationLink = ({
  href,
  activeHref,
  ariaLabel,
  children,
}: NavigationLinkProps) => {
  const isActive = href === activeHref;

  return (
    <Link
      aria-label={ariaLabel}
      aria-current={isActive ? "page" : undefined}
      className={clsx(
        "rounded-secondary px-3 py-1.5 font-mono text-sm font-bold transition-colors",
        {
          "bg-brand-red-500 text-white": isActive,
          "bg-neutral-800/50 text-white/40 hover:bg-neutral-700 hover:text-white focus-visible:bg-neutral-700 focus-visible:text-white active:bg-neutral-600":
            !isActive,
        },
      )}
      href={href}
      /**
       * The links are a flat filter bar: a hover sweep across it would
       * prefetch every page, and each page is large.
       */
      prefetch={false}
    >
      {children}
    </Link>
  );
};
