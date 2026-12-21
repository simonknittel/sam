import type { ChangelogEntrySource } from "@sam-monorepo/application";
import type { ChangelogEntry } from "../types";

export const toChangelogRequiresAuth = ({
  requiresPermission,
}: Pick<
  ChangelogEntry,
  "requiresPermission"
>): ChangelogEntrySource["requiresAuth"] =>
  requiresPermission
    ? {
        resource: requiresPermission.resource,
        operation: requiresPermission.action,
      }
    : null;
