import type {
  AccessItemKindConfiguration,
  AccessViewer,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";

/**
 * The admin mode is part of `authorize()`, thus it gives the override
 * permission of each kind
 */
export const toAccessViewer = (
  actor: Pick<Actor, "citizen" | "roleIds" | "authorize">,
  configuration: AccessItemKindConfiguration,
): AccessViewer => ({
  citizenId: actor.citizen?.id ?? null,
  roleIds: actor.roleIds,
  hasOverridePermission: actor.authorize(
    configuration.overridePermission.resource,
    configuration.overridePermission.operation,
  ),
  hasSharePermission:
    configuration.sharePermission !== null &&
    actor.authorize(
      configuration.sharePermission.resource,
      configuration.sharePermission.operation,
    ),
});
