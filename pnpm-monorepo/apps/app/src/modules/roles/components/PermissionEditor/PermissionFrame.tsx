import type { ReactNode } from "react";

interface Props {
  readonly title: string;
  readonly headingId?: string;
  readonly children: ReactNode;
}

/** A heading with a frame below it, for a group of permissions or rules */
export const PermissionFrame = ({ title, headingId, children }: Props) => {
  return (
    <section>
      <h4 id={headingId} className="font-bold">
        {title}
      </h4>

      <div className="mt-2 rounded-secondary border border-neutral-700 p-4">
        {children}
      </div>
    </section>
  );
};
