import { formatShard } from "@/modules/log-analyzer/utils/formatShard";
import { useId, type ReactNode } from "react";
import { FaServer } from "react-icons/fa6";

interface Props {
  /** The name of the game. Null for the citizens without a known shard. */
  readonly shard: string | null;
  readonly count: number;
  /** The list of the citizens */
  readonly children: ReactNode;
}

export const FriendShardGroup = ({ shard, count, children }: Props) => {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="border-l-2 border-white/20 pl-2"
    >
      <h3
        id={headingId}
        className="mb-1 flex items-center gap-2 text-sm text-white/60"
      >
        {shard !== null && <FaServer className="shrink-0" aria-hidden />}
        <span className="min-w-0 truncate" title={shard ?? undefined}>
          {shard === null ? "Ohne Shard" : (formatShard(shard) ?? shard)} (
          {count})
        </span>
      </h3>

      {children}
    </section>
  );
};
