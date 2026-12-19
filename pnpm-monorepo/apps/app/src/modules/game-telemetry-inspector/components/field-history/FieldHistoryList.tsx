import type { RouterOutputs } from "@/trpc/react";
import type { StateCapabilityId } from "@sam-monorepo/domain";
import { formatTimeWithSeconds } from "../../utils/formatTimeWithSeconds";
import { formatStateFieldValue } from "../../utils/stateValueRows";

type FieldHistory = RouterOutputs["gameTelemetryInspector"]["readFieldHistory"];

interface Props {
  readonly capabilityId: StateCapabilityId;
  readonly fieldPath: string;
  readonly history: FieldHistory;
}

/** The changes of a field, the newest first */
export const FieldHistoryList = ({
  capabilityId,
  fieldPath,
  history,
}: Props) => (
  // The focus makes the list scrollable with the keyboard
  <div
    tabIndex={0}
    role="group"
    aria-label="Änderungen"
    className="h-full overflow-y-auto"
  >
    <ol className="flex flex-col">
      {history.steps.toReversed().map((step, index) => (
        <li
          key={`${step.time.getTime()}-${index}`}
          className="flex gap-4 border-t border-white/5 py-1 first:border-t-0"
        >
          <span className="w-40 shrink-0 text-neutral-400 tabular-nums">
            {step.isContinued ? (
              "Davor"
            ) : (
              <time dateTime={step.time.toISOString()}>
                {formatTimeWithSeconds(step.time)}
              </time>
            )}
          </span>
          <StepValue
            capabilityId={capabilityId}
            fieldPath={fieldPath}
            value={step.value}
          />
        </li>
      ))}
    </ol>

    {history.isIncomplete && (
      <p className="border-t border-white/5 pt-2 text-neutral-500">
        Ältere Änderungen werden nicht angezeigt.
      </p>
    )}
  </div>
);

interface StepValueProps {
  readonly capabilityId: StateCapabilityId;
  readonly fieldPath: string;
  readonly value: FieldHistory["steps"][number]["value"];
}

const StepValue = ({ capabilityId, fieldPath, value }: StepValueProps) => {
  if (value === null)
    return <span className="text-neutral-500">Keine Daten</span>;

  const { text, meaning } = formatStateFieldValue(
    capabilityId,
    fieldPath,
    value,
  );
  return (
    <span className="min-w-0 wrap-anywhere">
      <span className="font-mono">{text}</span>
      {meaning !== null && (
        <span className="text-neutral-400"> ({meaning})</span>
      )}
    </span>
  );
};
