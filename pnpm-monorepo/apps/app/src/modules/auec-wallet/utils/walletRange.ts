import type { DateRange } from "@/modules/common/components/form/DateRangeInputs";
import { formatDate, formatDay } from "@/modules/common/utils/formatDate";
import { getDateRangeFilter } from "@/modules/common/utils/getDateRangeFilter";
import {
  AuecWalletRangePreset,
  DEFAULT_AUEC_WALLET_RANGE_PRESET,
  getAuecWalletCurrentPatchRange,
  getAuecWalletCustomRange,
  getAuecWalletPresetRange,
  type AuecWalletRange,
  type AuecWalletTimeRange,
} from "@sam-monorepo/domain";

/** The patches and "Aktueller Patch" are only for this game environment */
export const LIVE_GAME_ENVIRONMENT = "LIVE";

export const RANGE_PRESET_LABELS: Readonly<
  Record<AuecWalletRangePreset, string>
> = {
  [AuecWalletRangePreset.Last24Hours]: "24 Stunden",
  [AuecWalletRangePreset.Last7Days]: "7 Tage",
  [AuecWalletRangePreset.Last30Days]: "30 Tage",
  [AuecWalletRangePreset.Last90Days]: "90 Tage",
  [AuecWalletRangePreset.LastYear]: "1 Jahr",
  [AuecWalletRangePreset.ThisMonth]: "Dieser Monat",
  [AuecWalletRangePreset.PreviousMonth]: "Letzter Monat",
  [AuecWalletRangePreset.ThisYear]: "Dieses Jahr",
  [AuecWalletRangePreset.PreviousYear]: "Letztes Jahr",
  [AuecWalletRangePreset.CurrentPatch]: "Aktueller Patch",
  [AuecWalletRangePreset.All]: "Gesamt",
};

export enum WalletRangeKind {
  Preset = "preset",
  /** The days of the date fields */
  Days = "days",
  /** A selection in the graph */
  Zoom = "zoom",
}

/** The range that the wallet shows, and where it comes from */
export type WalletRange = AuecWalletRange &
  (
    | {
        readonly kind: WalletRangeKind.Preset;
        readonly preset: AuecWalletRangePreset;
      }
    | {
        readonly kind: WalletRangeKind.Days;
        readonly days: { readonly from: string; readonly to: string };
      }
    | { readonly kind: WalletRangeKind.Zoom }
  );

interface WalletRangeSelection {
  /** Null: the default preset */
  readonly preset: AuecWalletRangePreset | null;
  readonly days: DateRange;
  readonly zoom: Partial<AuecWalletTimeRange>;
}

/**
 * The range of the selection in the URL at the time `now`. A zoom wins over
 * the days, and the days win over the preset. A value that a user changed
 * in the URL and that gives no range is ignored. "Aktueller Patch" without a
 * release up to now gives the default preset.
 *
 * @param patches The releases of the LIVE patches. Empty for the other game
 *   environments.
 */
export const resolveWalletRange = (
  { preset, days, zoom }: WalletRangeSelection,
  now: Date,
  patches: readonly { readonly releasedAt: Date }[],
): WalletRange => {
  if (zoom.start && zoom.end && zoom.start < zoom.end)
    return {
      ...getAuecWalletCustomRange({ start: zoom.start, end: zoom.end }),
      kind: WalletRangeKind.Zoom,
    };

  const { gte, lt } = getDateRangeFilter(days.from, days.to);
  if (days.from && days.to && gte && lt && gte < lt)
    return {
      ...getAuecWalletCustomRange({ start: gte, end: lt }),
      kind: WalletRangeKind.Days,
      days: { from: days.from, to: days.to },
    };

  const currentPatchRange =
    preset === AuecWalletRangePreset.CurrentPatch
      ? getAuecWalletCurrentPatchRange(patches, now)
      : null;
  if (currentPatchRange)
    return {
      ...currentPatchRange,
      kind: WalletRangeKind.Preset,
      preset: AuecWalletRangePreset.CurrentPatch,
    };

  const otherPreset =
    preset === null || preset === AuecWalletRangePreset.CurrentPatch
      ? DEFAULT_AUEC_WALLET_RANGE_PRESET
      : preset;

  return {
    ...getAuecWalletPresetRange(otherPreset, now),
    kind: WalletRangeKind.Preset,
    preset: otherPreset,
  };
};

/** The text of the range in the toolbar */
export const getWalletRangeLabel = (range: WalletRange) => {
  switch (range.kind) {
    case WalletRangeKind.Preset:
      return RANGE_PRESET_LABELS[range.preset];

    case WalletRangeKind.Days:
      return `${formatDay(range.days.from)} – ${formatDay(range.days.to)}`;

    case WalletRangeKind.Zoom:
      return `${formatDate(range.start)} – ${formatDate(range.end)}`;

    default:
      throw new Error(
        `Unknown range kind: ${JSON.stringify(range satisfies never)}`,
      );
  }
};
