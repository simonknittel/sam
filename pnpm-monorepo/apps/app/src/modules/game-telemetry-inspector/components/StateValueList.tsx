import { LIVE_STATUS_SEVERITY_CLASS_NAMES } from "@/modules/remote-control-program/components/live-status/liveStatusSeverityClassNames";
import { VALUE_SEVERITY_TEXTS } from "@/modules/remote-control-program/components/live-status/liveStatusTexts";
import type { LiveStatusSeverity } from "@/modules/remote-control-program/utils/liveStatus";
import {
  getStateFieldDescription,
  hasStateFieldHistory,
  StateFieldContentKind,
  type FieldHistoryRange,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import {
  getStateValueRows,
  type StateValueCell,
  type StateValueRow,
} from "../utils/stateValueRows";
import { FieldHistoryPopover } from "./field-history/FieldHistoryPopover";
import { FieldName } from "./FieldName";

interface RowContextProps {
  readonly ownerCitizenId: string;
  readonly capabilityId: StateCapabilityId;
  readonly gameEnvironment: string | null;
  readonly historyRange: FieldHistoryRange;
  readonly onHistoryRangeChange: (range: FieldHistoryRange) => void;
}

interface Props extends RowContextProps {
  readonly value: unknown;
  /**
   * The colors of the values with limits, by their path (see
   * `getValueSeverities()`). Empty for a stale state, like in the lineup.
   */
  readonly severities: ReadonlyMap<string, LiveStatusSeverity>;
}

/**
 * Each field of the value of a state with its JSON path, the popover with its
 * description and the popover with its history. A wide screen shows the rows in two columns.
 *
 * The columns are CSS columns of one list: when the number of the fields
 * changes, a row can move to the other column and keep its open popover.
 */
export const StateValueList = ({
  value,
  severities,
  ...rowContextProps
}: Props) => (
  <dl className="gap-x-8 text-sm lg:columns-2">
    {getStateValueRows(rowContextProps.capabilityId, value).map((row) => (
      <StateValueListRow
        key={row.path}
        row={row}
        severity={severities.get(row.path)}
        {...rowContextProps}
      />
    ))}
  </dl>
);

interface StateValueListRowProps extends RowContextProps {
  readonly row: StateValueRow;
  readonly severity: LiveStatusSeverity | undefined;
}

const StateValueListRow = ({
  row: { path, value },
  severity,
  ownerCitizenId,
  capabilityId,
  gameEnvironment,
  historyRange,
  onHistoryRangeChange,
}: StateValueListRowProps) => {
  const content = <StateValueContent value={value} severity={severity} />;

  return (
    // The paths are longer than most values
    <div className="grid break-inside-avoid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] border-t border-white/5">
      <dt className="py-0.5 pr-4 font-mono wrap-break-word text-neutral-400">
        <FieldName
          name={path}
          description={getStateFieldDescription(capabilityId, path)}
        />
      </dt>
      <dd className="py-0.5 break-all">
        {hasStateFieldHistory(capabilityId, path) ? (
          <FieldHistoryPopover
            field={{
              ownerCitizenId,
              capabilityId,
              fieldPath: path,
              gameEnvironment,
            }}
            range={historyRange}
            onRangeChange={onHistoryRangeChange}
          >
            {content}
          </FieldHistoryPopover>
        ) : (
          // The same inset as the values with a history
          <div className="px-1">{content}</div>
        )}
      </dd>
    </div>
  );
};

interface StateValueContentProps {
  readonly value: StateValueCell;
  readonly severity: LiveStatusSeverity | undefined;
}

const StateValueContent = ({ value, severity }: StateValueContentProps) => {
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
