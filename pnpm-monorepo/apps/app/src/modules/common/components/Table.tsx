import clsx from "clsx";
import type { CSSProperties, ReactNode, Ref } from "react";

interface TableProps {
  readonly className?: string;
  /**
   * Mainly an escape hatch for breakpoint-specific column sets: redefining the
   * columns custom property here sits closer to the cells than the wrapper
   * below and therefore wins.
   */
  readonly tableClassName?: string;
  /**
   * The `grid-template-columns`, e.g. `"150px 250px minmax(280px,1fr)"`. A
   * custom property so it is declared once here instead of being threaded into
   * the head and every row — a React context would not do, since most tables
   * are built in server components.
   */
  readonly columns: string;
  /** Pixels */
  readonly minWidth?: number;
  readonly children: ReactNode;
}

export const Table = ({
  className,
  tableClassName,
  columns,
  minWidth,
  children,
}: TableProps) => {
  return (
    <div
      // Positioned: without it, the `sr-only` titles of the columns on the right
      // are outside of the scroll area, and the page scrolls sideways
      className={clsx("relative w-full overflow-x-auto", className)}
      style={{ "--table-columns": columns } satisfies CSSProperties}
    >
      <table
        className={clsx("w-full", tableClassName)}
        style={minWidth ? { minWidth: `${minWidth}px` } : undefined}
      >
        {children}
      </table>
    </div>
  );
};

interface THeadProps {
  readonly className?: string;
  readonly children: ReactNode;
}

export const THead = ({ className, children }: THeadProps) => {
  return (
    <thead>
      <tr
        className={clsx(
          "grid grid-cols-(--table-columns) items-center gap-2 border-b border-white/20 pb-2 text-left font-mono text-sm whitespace-nowrap text-white/40 uppercase *:font-normal",
          className,
        )}
      >
        {children}
      </tr>
    </thead>
  );
};

interface TBodyProps {
  readonly className?: string;
  readonly children: ReactNode;
}

export const TBody = ({ className, children }: TBodyProps) => {
  return <tbody className={clsx(className)}>{children}</tbody>;
};

export enum TableRowAlignment {
  Center = "center",
  Top = "top",
}

interface TRowProps {
  readonly className?: string;
  readonly alignment?: TableRowAlignment;
  readonly style?: CSSProperties;
  readonly ref?: Ref<HTMLTableRowElement>;
  readonly children: ReactNode;
}

export const TRow = ({
  className,
  alignment = TableRowAlignment.Center,
  style,
  ref,
  children,
}: TRowProps) => {
  return (
    <tr
      ref={ref}
      style={style}
      className={clsx(
        "grid grid-cols-(--table-columns) gap-2 border-t border-white/5 py-1 hover:bg-white/5",
        {
          "items-center": alignment === TableRowAlignment.Center,
          "items-start": alignment === TableRowAlignment.Top,
        },
        className,
      )}
    >
      {children}
    </tr>
  );
};
