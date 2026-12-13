import { choiceFilter, type ChoiceFilterInput } from "./listFilters";

/** The states of the entries of a list. Each list offers the states it has. */
export enum RecordStatus {
  Active = "active",
  Expired = "expired",
  Deleted = "deleted",
  All = "all",
}

const RECORD_STATUS_LABELS: Record<RecordStatus, string> = {
  [RecordStatus.Active]: "Aktiv",
  [RecordStatus.Expired]: "Abgelaufen",
  [RecordStatus.Deleted]: "Gelöscht",
  [RecordStatus.All]: "Alle",
};

type ValueByStatus<Value extends string> = Readonly<
  Partial<Record<RecordStatus, Value>>
> & { readonly [RecordStatus.Active]: Value };

const isStatusList = (
  statusesOrValues: readonly RecordStatus[] | ValueByStatus<string>,
): statusesOrValues is readonly RecordStatus[] =>
  Array.isArray(statusesOrValues);

/**
 * The filter "Status" of a list. The choices have the order of
 * `RecordStatus`, and the active entries are the default. A list gives the
 * states it has, or for each of its states the value of its query; this value
 * is also the value of the URL.
 */
export function statusFilter<Status extends RecordStatus>(
  statuses: readonly Status[],
): ChoiceFilterInput<Status>;

export function statusFilter<Value extends string>(
  valueByStatus: ValueByStatus<Value>,
): ChoiceFilterInput<Value>;

export function statusFilter(
  statusesOrValues: readonly RecordStatus[] | ValueByStatus<string>,
) {
  const valueByStatus: Partial<Record<RecordStatus, string>> = isStatusList(
    statusesOrValues,
  )
    ? Object.fromEntries(statusesOrValues.map((status) => [status, status]))
    : statusesOrValues;

  const defaultValue = valueByStatus[RecordStatus.Active];
  if (defaultValue === undefined)
    throw new Error("A status filter needs the active entries");

  return choiceFilter({
    label: "Status",
    choices: Object.values(RecordStatus).flatMap((status) => {
      const value = valueByStatus[status];
      return value === undefined
        ? []
        : [{ value, label: RECORD_STATUS_LABELS[status] }];
    }),
    defaultValue,
  });
}
