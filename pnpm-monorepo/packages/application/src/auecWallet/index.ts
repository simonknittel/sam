/**
 * The aUEC Wallet: a consumer of `wallet_balance` and `log_entries` of the
 * Remote Control Program. It has no permission of its own: the use cases of
 * the Remote Control Program apply its switch, its permission and the
 * grants. The wallet derives the points, the sums and the comparisons from
 * the raw rows (principle 15 of `docs/architecture/remote-control-program/README.md`).
 */
export {
  listAuecWalletGameEnvironments,
  listAuecWalletGameEnvironmentsInputSchema,
  type ListAuecWalletGameEnvironmentsInput,
} from "./listAuecWalletGameEnvironments.js";
export {
  listAuecWalletOwners,
  type AuecWalletOwner,
  type AuecWalletOwners,
} from "./listAuecWalletOwners.js";
export {
  listAuecWalletPatches,
  type AuecWalletPatch,
  type AuecWalletPatches,
} from "./listAuecWalletPatches.js";
export {
  readAuecWalletBalance,
  readAuecWalletBalanceInputSchema,
  type AuecWalletBalance,
  type ReadAuecWalletBalanceInput,
} from "./readAuecWalletBalance.js";
export {
  readAuecWalletLogEntries,
  readAuecWalletLogEntriesInputSchema,
  type AuecWalletLogEntries,
  type ReadAuecWalletLogEntriesInput,
} from "./readAuecWalletLogEntries.js";
