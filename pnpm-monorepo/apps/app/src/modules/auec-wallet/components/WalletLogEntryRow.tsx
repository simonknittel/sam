import { TRow } from "@/modules/common/components/Table";
import { formatDate } from "@/modules/common/utils/formatDate";
import { EntryGameBuildCell } from "@/modules/log-analyzer/components/EntryGameBuildCell";
import {
  deriveEntryFields,
  PATTERNS,
} from "@/modules/log-analyzer/utils/PATTERNS";
import type { LogFeedEntry } from "@/modules/remote-control-program/consumer/logFeedEntry";

interface Props {
  readonly entry: LogFeedEntry;
}

/**
 * A row like the row of the Log Analyzer, without the owner and the upload:
 * each entry of the wallet has the same owner and is uploaded
 */
export const WalletLogEntryRow = ({ entry }: Props) => {
  const { title, icon: Icon } = PATTERNS[entry.type];
  const { message } = deriveEntryFields(entry.type, entry.groups);
  const date = formatDate(entry.eventAt);

  return (
    <TRow>
      <td className="truncate" title={date ?? undefined}>
        <time dateTime={entry.eventAt.toISOString()}>{date}</time>
      </td>

      <td className="flex min-w-0 items-center gap-2 text-white/40">
        <Icon className="shrink-0" />
        <span className="min-w-0 truncate" title={title}>
          {title}
        </span>
      </td>

      <td className="truncate">{message}</td>

      <EntryGameBuildCell
        gameEnvironment={entry.gameEnvironment}
        gameBuild={entry.gameBuild}
      />
    </TRow>
  );
};
