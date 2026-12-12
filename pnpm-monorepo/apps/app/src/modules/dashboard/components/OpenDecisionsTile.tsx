import { getOpenDecisionEntries } from "@/modules/apps/utils/queries/getOpenDecisionEntries";
import type { OpenDecisionEntry } from "@/modules/apps/utils/types";
import { AccordeonLink } from "@/modules/common/components/Accordeon";
import { Link } from "@/modules/common/components/Link";
import clsx from "clsx";

interface Props {
  readonly className?: string;
}

/** Shows nothing when no decision waits for the viewer */
export const OpenDecisionsTile = async ({ className }: Props) => {
  const entries = await getOpenDecisionEntries();
  if (entries.length <= 0) return null;

  return (
    <section className={clsx(className)}>
      <h2 className="self-start font-mono text-lg text-white/60 uppercase">
        Wartet auf dich
      </h2>

      <ul className="mt-2 flex flex-col gap-px">
        {entries.map((entry) => (
          <OpenDecisionRow key={entry.key} entry={entry} />
        ))}
      </ul>
    </section>
  );
};

interface OpenDecisionRowProps {
  readonly entry: OpenDecisionEntry;
}

const OpenDecisionRow = ({ entry }: OpenDecisionRowProps) => {
  return (
    <li className="relative flex overflow-hidden corners-secondary bg-secondary outline-offset-2 outline-interaction-700 focus-within:bg-neutral-800 hover:bg-neutral-800 has-[a:active]:bg-neutral-700 has-[a:focus-visible]:outline-2">
      <div className="min-w-0 flex-1 p-2">
        <h3 className="font-bold wrap-break-word">
          <Link
            href={entry.href}
            className="outline-hidden after:absolute after:inset-0"
          >
            {entry.subjectName}
          </Link>
        </h3>

        <p className="text-sm text-neutral-500">
          {entry.appName} · {entry.description}
        </p>
      </div>

      <AccordeonLink />
    </li>
  );
};
