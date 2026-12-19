import { BreakableName } from "@/modules/common/components/BreakableName";
import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "@/modules/events/components/LineupLiveStatus/liveStatusSeverityClassNames";
import { VALUE_SEVERITY_TEXTS } from "@/modules/events/components/LineupLiveStatus/liveStatusTexts";
import type { LiveStatusSeverity } from "@/modules/events/utils/lineupLiveStatus";
import {
  hasStateFieldHistory,
  StateFieldContentKind,
  type FieldHistoryRange,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import {
  getStateValueRows,
  type StateValueCell,
} from "../utils/stateValueRows";
import { FieldHistoryPopover } from "./field-history/FieldHistoryPopover";

interface Props {
  readonly ownerCitizenId: string;
  readonly capabilityId: StateCapabilityId;
  readonly gameEnvironment: string | null;
  readonly value: unknown;
  /**
   * The colors of the values with limits, by their path (see
   * `getValueSeverities()`). Empty for a stale state, like in the lineup.
   */
  readonly severities: ReadonlyMap<string, LiveStatusSeverity>;
  readonly historyRange: FieldHistoryRange;
  readonly onHistoryRangeChange: (range: FieldHistoryRange) => void;
}

/**
 * Each field of the value of a state with its JSON path and the popover with
 * its history. A wide screen shows the first half of the rows on the left and
 * the second half on the right.
 */
export const StateValueTable = ({
  ownerCitizenId,
  capabilityId,
  gameEnvironment,
  value,
  severities,
  historyRange,
  onHistoryRangeChange,
}: Props) => {
  const rows = getStateValueRows(capabilityId, value);
  const half = Math.ceil(rows.length / 2);

  return (
    <div className="grid gap-x-8 lg:grid-cols-2">
      {[rows.slice(0, half), rows.slice(half)].map(
        (columnRows, index) =>
          columnRows.length > 0 && (
            <table
              key={index}
              className="w-full table-fixed self-start text-sm"
            >
              {/* The paths are longer than most values */}
              <colgroup>
                <col className="w-3/5" />
                <col />
              </colgroup>

              <thead className="sr-only">
                <tr>
                  <th scope="col">Pfad</th>
                  <th scope="col">Wert</th>
                </tr>
              </thead>

              <tbody>
                {columnRows.map((row) => {
                  const valueCell = (
                    <ValueCell
                      value={row.value}
                      severity={severities.get(row.path)}
                    />
                  );

                  return (
                  <tr key={row.path} className="border-t border-white/5">
                    <th
                      scope="row"
                      className="py-0.5 pr-4 text-left align-top font-mono font-normal wrap-break-word text-neutral-400"
                    >
                      <BreakableName name={row.path} />
                    </th>
                    <td className="py-0.5 align-top break-all">
                      {hasStateFieldHistory(capabilityId, row.path) ? (
                        <FieldHistoryPopover
                          field={{
                            ownerCitizenId,
                            capabilityId,
                            fieldPath: row.path,
                            gameEnvironment,
                          }}
                          range={historyRange}
                          onRangeChange={onHistoryRangeChange}
                        >
                          {valueCell}
                        </FieldHistoryPopover>
                      ) : (
                        // The same inset as the values with a history
                        <div className="px-1">{valueCell}</div>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          ),
      )}
    </div>
  );
};

interface ValueCellProps {
  readonly value: StateValueCell;
  readonly severity: LiveStatusSeverity | undefined;
}

const ValueCell = ({ value, severity }: ValueCellProps) => {
  switch (value.kind) {
    case StateFieldContentKind.Null:
      return <span className="text-neutral-500">Keine Daten</span>;

    case StateFieldContentKind.Empty:
      return <span className="text-neutral-500">Keine Einträge</span>;

    case StateFieldContentKind.Scalar:
      return (
        <>
          <span
            className={clsx(
              "font-mono",
              severity && LIVE_STATUS_SEVERITY_CLASS_NAMES[severity],
            )}
          >
            {value.text}
          </span>
          {value.meaning !== null && (
            <span className="text-neutral-400"> ({value.meaning})</span>
          )}
          {/* The color is not the only sign of the severity */}
          {severity && (
            <span className="sr-only"> ({VALUE_SEVERITY_TEXTS[severity]})</span>
          )}
        </>
      );

    default:
      throw new Error(`Unknown state value kind: ${value satisfies never}`);
  }
};
