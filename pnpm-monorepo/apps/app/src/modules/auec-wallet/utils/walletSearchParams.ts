import { AuecWalletRangePreset } from "@sam-monorepo/domain";
import {
  parseAsIsoDateTime,
  parseAsString,
  parseAsStringEnum,
  type inferParserType,
} from "nuqs";

/**
 * The value of `environment` for the rows without a game environment. A game
 * environment has no lowercase letters (`GAME_ENVIRONMENT_PATTERN`), thus the
 * value cannot be the name of one.
 */
const UNKNOWN_GAME_ENVIRONMENT_PARAMETER = "unknown";

export enum PatchesParameter {
  Hidden = "off",
}

/** The state of the aUEC Wallet in the URL (see `resolveWalletRange()`) */
export const walletSearchParams = {
  /**
   * The citizen id of the owner. Without it: the viewer, and the page adds the
   * id of the viewer.
   */
  citizen: parseAsString,
  environment: parseAsString,
  range: parseAsStringEnum(Object.values(AuecWalletRangePreset)),
  /** `YYYY-MM-DD` in the time zone of the organization */
  from: parseAsString,
  /** `YYYY-MM-DD` in the time zone of the organization, inclusive */
  to: parseAsString,
  zoom_start: parseAsIsoDateTime,
  zoom_end: parseAsIsoDateTime,
  /** Without it: the stored choice of the browser */
  patches: parseAsStringEnum(Object.values(PatchesParameter)),
};

export type WalletSearchParams = inferParserType<typeof walletSearchParams>;

export const toGameEnvironmentParameter = (gameEnvironment: string | null) =>
  gameEnvironment ?? UNKNOWN_GAME_ENVIRONMENT_PARAMETER;

/** Undefined without a parameter */
export const parseGameEnvironmentParameter = (parameter: string | null) => {
  if (parameter === null) return undefined;
  if (parameter === UNKNOWN_GAME_ENVIRONMENT_PARAMETER) return null;
  return parameter;
};
