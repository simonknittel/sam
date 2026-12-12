import { requireAuthenticationPage } from "@/modules/auth/server";
import type { ChangelogEntry } from "../types";

/** The entries that the viewer sees redacted, because a permission is missing */
export const getRedactedChangelogEntryKeys = async (
  entries: readonly ChangelogEntry[],
) => {
  const authentication = await requireAuthenticationPage();

  const isRedacted = await Promise.all(
    entries.map(
      async ({ requiresPermission }) =>
        requiresPermission !== undefined &&
        !(await authentication.authorize(
          requiresPermission.resource,
          requiresPermission.action,
        )),
    ),
  );

  return new Set(
    entries.filter((_, index) => isRedacted[index]).map((entry) => entry.key),
  );
};
