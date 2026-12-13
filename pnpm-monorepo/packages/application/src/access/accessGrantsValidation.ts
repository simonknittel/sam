import {
  AccessGranteeKind,
  findAccessGrantsProblem,
  type AccessGrant,
  type AccessItemKindConfiguration,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import { requireVisibleRoles } from "../roles/roleVisibility.js";
import { requireActiveCitizens } from "../spynet/requireActiveCitizens.js";
import {
  AccessErrorMessage,
  getAccessGrantsProblemMessage,
} from "./accessErrors.js";

const getRoleIds = (grants: readonly AccessGrant[]) =>
  grants.flatMap(({ grantee }) =>
    grantee.kind === AccessGranteeKind.Role ? [grantee.roleId] : [],
  );

/**
 * The checks of the new grants of an item: the levels, the grantee kinds and
 * the limits of the kind, the roles that the actor may see, like in the role
 * pickers, and the citizens that exist and are not deleted. A role of the
 * previous grants stays valid also when the actor cannot see it.
 */
export const requireValidAccessGrants = async (
  context: Pick<ApplicationContext, "prisma">,
  actor: Pick<Actor, "authorize">,
  configuration: AccessItemKindConfiguration,
  grants: readonly AccessGrant[],
  previousGrants: readonly AccessGrant[] = [],
): Promise<void> => {
  const problem = findAccessGrantsProblem(configuration, grants);
  if (problem !== null)
    throw new ValidationError(getAccessGrantsProblemMessage(problem));

  const previousRoleIds = new Set(getRoleIds(previousGrants));
  await requireVisibleRoles(
    context,
    actor,
    getRoleIds(grants).filter((roleId) => !previousRoleIds.has(roleId)),
    AccessErrorMessage.UnknownRole,
  );
  await requireActiveCitizens(
    context,
    grants.flatMap(({ grantee }) =>
      grantee.kind === AccessGranteeKind.Citizen ? [grantee.citizenId] : [],
    ),
    AccessErrorMessage.UnknownCitizen,
  );
};
