export interface BalanceChartPatch {
  readonly id: string;
  readonly version: string;
  readonly name: string | null;
  readonly releasedAt: Date;
  readonly isWipe: boolean;
}

/** The label at the line of the patch: short, because it is vertical */
export const getPatchLineLabel = ({ version, isWipe }: BalanceChartPatch) =>
  isWipe ? `${version} (Wipe)` : version;

/** The patch in the tooltip, with its name */
export const getPatchTitle = ({ version, name }: BalanceChartPatch) =>
  name ? `Patch ${version} – ${name}` : `Patch ${version}`;

/** The latest patch that was released at or before the time (milliseconds) */
export const findPatchAt = (
  patches: readonly BalanceChartPatch[],
  time: number,
) =>
  patches.reduce<BalanceChartPatch | undefined>(
    (latest, patch) =>
      patch.releasedAt.getTime() <= time &&
      (!latest || patch.releasedAt > latest.releasedAt)
        ? patch
        : latest,
    undefined,
  );
