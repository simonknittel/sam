import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { RelativeDate } from "@/modules/common/components/RelativeDate";
import type { CitizenReference } from "@sam-monorepo/application";

interface Props {
  readonly citizen: CitizenReference;
  /** Null when the viewer can read no older value */
  readonly lastSeenAt: Date | null;
  readonly now: Date;
}

/** A citizen who shares live data, but whose game sends none now */
export const InactiveFriend = ({ citizen, lastSeenAt, now }: Props) => (
  <li className="flex items-center justify-between gap-2 px-2 py-0.5 text-sm">
    <span
      className="min-w-0 truncate opacity-60"
      title={citizen.handle ?? citizen.id}
    >
      <CitizenLink citizen={citizen} />
    </span>

    {lastSeenAt && (
      <RelativeDate
        date={lastSeenAt}
        now={now}
        className="shrink-0 text-xs text-neutral-500"
      />
    )}
  </li>
);
