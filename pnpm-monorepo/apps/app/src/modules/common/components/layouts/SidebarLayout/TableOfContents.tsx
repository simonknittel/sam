import clsx from "clsx";

export interface TableOfContentsItem {
  readonly id: string;
  readonly label: string;
  /** The sections inside of this section, one level */
  readonly items?: readonly TableOfContentsItem[];
}

interface Props {
  readonly className?: string;
  readonly items: readonly TableOfContentsItem[];
}

export const TableOfContents = ({ className, items }: Props) => {
  return (
    <nav
      aria-label="Inhalt"
      className={clsx("corners-secondary bg-secondary p-2", className)}
    >
      {/* Below md, the toggle button of `SidebarLayout` already names the list */}
      <p className="hidden font-mono text-sm text-white/40 uppercase md:block">
        Inhalt
      </p>

      <ul className="flex flex-col gap-0.5 md:mt-1">
        {items.map((item) => (
          <li key={item.id}>
            <TableOfContentsLink item={item} />

            {item.items && item.items.length > 0 && (
              <ul className="mt-0.5 ml-2 flex flex-col gap-0.5 border-l border-white/10 pl-1">
                {item.items.map((subItem) => (
                  <li key={subItem.id}>
                    <TableOfContentsLink item={subItem} className="text-sm" />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
};

interface TableOfContentsLinkProps {
  readonly item: TableOfContentsItem;
  readonly className?: string;
}

const TableOfContentsLink = ({ item, className }: TableOfContentsLinkProps) => (
  <a
    href={`#${item.id}`}
    className={clsx(
      "block rounded-secondary px-2 py-1 text-neutral-300 hover:bg-white/5 hover:text-interaction-500 focus-visible:bg-white/5 focus-visible:text-interaction-500 active:bg-white/10",
      className,
    )}
  >
    {item.label}
  </a>
);
