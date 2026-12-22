import { CitizenLink } from "@/modules/common/components/CitizenLink";
import type { CitizenReference } from "@sam-monorepo/application";

interface Props {
  readonly citizen: CitizenReference;
}

/** A citizen who shares live data, but whose game sends none now */
export const InactiveFriend = ({ citizen }: Props) => (
  <li
    className="truncate px-2 py-0.5 text-sm"
    title={citizen.handle ?? citizen.id}
  >
    <span className="opacity-60">
      <CitizenLink citizen={citizen} />
    </span>
  </li>
);
