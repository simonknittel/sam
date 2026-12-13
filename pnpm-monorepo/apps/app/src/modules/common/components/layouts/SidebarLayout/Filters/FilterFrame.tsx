import type { ReactNode } from "react";

interface Props {
  readonly label: ReactNode;
  readonly children: ReactNode;
}

/** The frame and the label of a filter in the sidebar */
export const FilterFrame = ({ label, children }: Props) => (
  <div className="corners-secondary bg-secondary p-2">
    <p className="flex items-center gap-1 font-mono text-sm text-white/40 uppercase">
      {label}
    </p>

    {children}
  </div>
);
