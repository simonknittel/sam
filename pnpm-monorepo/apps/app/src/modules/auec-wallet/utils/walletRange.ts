import type { DateRange } from "@/modules/common/components/form/DateRangeInputs";
import { TIME_RANGE_PRESET_LABELS } from "@/modules/common/components/form/TimeRangePresetButtons";
import { formatDate, formatDay } from "@/modules/common/utils/formatDate";
import { getDateRangeFilter } from "@/modules/common/utils/getDateRangeFilter";
import {
  DEFAULT_AUEC_WALLET_RANGE_PRESET,
  getAuecWalletCurrentPatchRange,
  getAuecWalletCustomRange,
  getAuecWalletPresetRange,
  TimeRangePreset,
  type AuecWalletRange,
  type AuecWalletTimeRange,
} from "@sam-monorepo/domain";

/** The patches and "Aktueller Patch" are only for this game environment */
export const LIVE_GAME_ENVIRONMENT = "LIVE";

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
        readonly preset: TimeRangePreset;
      }
    | {
        readonly kind: WalletRangeKind.Days;
        readonly days: { readonly from: string; readonly to: string };
      }
    | { readonly kind: WalletRangeKind.Zoom }
  );

interface WalletRangeSelection {
  /** Null: the default preset */
  readonly preset: TimeRangePreset | null;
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
    preset === TimeRangePreset.CurrentPatch
      ? getAuecWalletCurrentPatchRange(patches, now)
      : null;
  if (currentPatchRange)
    return {
      ...currentPatchRange,
      kind: WalletRangeKind.Preset,
      preset: TimeRangePreset.CurrentPatch,
    };

  const otherPreset =
    preset === null || preset === TimeRangePreset.CurrentPatch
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
      return TIME_RANGE_PRESET_LABELS[range.preset];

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
