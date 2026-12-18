import { BreakableName } from "@/modules/common/components/BreakableName";
import type { StateCapabilityId } from "@sam-monorepo/domain";
import {
  getStateValueRows,
  StateValueKind,
  type StateValueCell,
} from "../utils/stateValueRows";

interface Props {
  readonly capabilityId: StateCapabilityId;
  readonly value: unknown;
}

/**
 * Each field of the value of a state with its JSON path. A wide screen shows
 * the first half of the rows on the left and the second half on the right.
 */
export const StateValueTable = ({ capabilityId, value }: Props) => {
  const rows = getStateValueRows(capabilityId, value);
  const half = Math.ceil(rows.length / 2);

  return (
    <div className="grid gap-x-8 lg:grid-cols-2">
      {[rows.slice(0, half), rows.slice(half)].map(
        (columnRows, index) =>
          columnRows.length > 0 && (
            <table key={index} className="w-full table-fixed self-start text-sm">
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
                {columnRows.map((row) => (
                  <tr key={row.path} className="border-t border-white/5">
                    <th
                      scope="row"
                      className="py-0.5 pr-4 text-left align-top font-mono font-normal wrap-break-word text-neutral-400"
                    >
                      <BreakableName name={row.path} />
                    </th>
                    <td className="py-0.5 align-top break-all">
                      <ValueCell value={row.value} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ),
      )}
    </div>
  );
};

interface ValueCellProps {
  readonly value: StateValueCell;
}

const ValueCell = ({ value }: ValueCellProps) => {
  switch (value.kind) {
    case StateValueKind.Null:
      return <span className="text-neutral-500">Keine Daten</span>;

    case StateValueKind.Empty:
      return <span className="text-neutral-500">Keine Einträge</span>;

    case StateValueKind.Scalar:
      return (
        <>
          <span className="font-mono">{value.text}</span>
          {value.meaning !== null && (
            <span className="text-neutral-400"> ({value.meaning})</span>
          )}
        </>
      );

    default:
      throw new Error(`Unknown state value kind: ${value satisfies never}`);
  }
};
