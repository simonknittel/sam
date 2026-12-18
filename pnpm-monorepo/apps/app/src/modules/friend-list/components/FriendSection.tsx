import { useId, type ReactNode } from "react";

interface Props {
  readonly title: string;
  readonly count: number;
  /** One or more lists */
  readonly children: ReactNode;
}

export const FriendSection = ({ title, count, children }: Props) => {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId}>
      <h2
        id={headingId}
        className="font-mono text-xs font-bold text-white/40 uppercase"
      >
        {title} ({count})
      </h2>

      <div className="mt-2 flex flex-col gap-3">{children}</div>
    </section>
  );
};
